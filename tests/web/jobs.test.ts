import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ImproveError } from '../../src/core/index.ts';
import { createJobStore } from '../../src/web/jobs.ts';

describe('createJobStore', () => {
  it('settles a job with the improver result', async () => {
    const store = createJobStore(async (t) => [`${t}!`, `${t}?`], 60_000);
    const job = store.create('hi');
    assert.equal(job.state.status, 'pending');
    await job.settled;
    assert.deepEqual(store.get(job.id)?.state, { status: 'done', options: ['hi!', 'hi?'] });
  });

  it('carries the core error message and retryability into the job', async () => {
    const store = createJobStore(async () => {
      throw new ImproveError('empty-input', 'No text was selected.');
    }, 60_000);
    const job = store.create(' ');
    await job.settled;
    assert.deepEqual(job.state, { status: 'error', message: 'No text was selected.', retryable: false });
  });

  it('retries a failed job with the same text', async () => {
    let attempt = 0;
    const store = createJobStore(async (t) => {
      if (++attempt === 1) throw new ImproveError('timeout', 'slow');
      return [t, t];
    }, 60_000);
    const job = store.create('hi');
    await job.settled;
    assert.deepEqual(job.state, { status: 'error', message: 'slow', retryable: true });
    await store.retry(job.id)?.settled;
    assert.deepEqual(job.state, { status: 'done', options: ['hi', 'hi'] });
  });

  it('forgets jobs after the TTL', async () => {
    const store = createJobStore(async () => ['a', 'b'], 5);
    const job = store.create('hi');
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(store.get(job.id), undefined);
  });
});
