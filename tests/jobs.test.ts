import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createJobStore } from '../server/jobs.ts';

describe('createJobStore', () => {
  it('settles a job with the improver result', async () => {
    const store = createJobStore(async (t) => [`${t}!`, `${t}?`], 60_000);
    const job = store.create('hi');
    assert.equal(job.state.status, 'pending');
    await job.settled;
    assert.deepEqual(store.get(job.id)?.state, { status: 'done', options: ['hi!', 'hi?'] });
  });

  it('fails empty text without calling the improver', async () => {
    let called = false;
    const store = createJobStore(async () => ((called = true), []), 60_000);
    const job = store.create('   ');
    await job.settled;
    assert.deepEqual(job.state, { status: 'error', message: 'No text was selected.' });
    assert.equal(called, false);
  });

  it('retries a failed job with the same text', async () => {
    let attempt = 0;
    const store = createJobStore(async (t) => {
      if (++attempt === 1) throw new Error('flaky');
      return [t, t];
    }, 60_000);
    const job = store.create('hi');
    await job.settled;
    assert.deepEqual(job.state, { status: 'error', message: 'flaky' });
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
