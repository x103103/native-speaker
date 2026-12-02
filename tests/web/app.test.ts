import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, request, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { createApp } from '../../src/web/app.ts';
import { createJobStore } from '../../src/web/jobs.ts';

let server: Server;
let base: string;
let release: () => void = () => {};

before(async () => {
  const gate = () => new Promise<void>((r) => (release = r));
  const jobs = createJobStore(async (t) => {
    await gate();
    return [`${t} 1`, `${t} 2`];
  }, 60_000);
  server = createServer(createApp({ jobs, publicDir: join(import.meta.dirname, '..', '..', 'src', 'web', 'public'), longPollMs: 50 }));
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(() => server.close());

const trusted = { 'x-improve-text': '1' };

describe('app', () => {
  it('serves the page for job URLs', async () => {
    const res = await fetch(`${base}/j/abc-123`);
    assert.equal(res.status, 200);
    assert.match(await res.text(), /<title>Improve Text<\/title>/);
  });

  it('refuses to start a job without the client header', async () => {
    const res = await fetch(`${base}/api/jobs`, { method: 'POST', body: 'hi' });
    assert.equal(res.status, 403);
  });

  it('refuses requests addressed to a foreign host name', async () => {
    const { port } = server.address() as AddressInfo;
    const status = await new Promise<number>((resolve, reject) => {
      request({ host: '127.0.0.1', port, path: '/health', headers: { host: 'evil.example' } }, (res) => {
        res.resume();
        resolve(res.statusCode ?? 0);
      })
        .on('error', reject)
        .end();
    });
    assert.equal(status, 403);
  });

  it('creates a job, long-polls while pending, then returns options', async () => {
    const created = await fetch(`${base}/api/jobs`, { method: 'POST', headers: trusted, body: 'hello' });
    assert.equal(created.status, 201);
    const id = await created.text();

    const pending = await (await fetch(`${base}/api/jobs/${id}?wait=1`)).json();
    assert.equal(pending.status, 'pending');

    release();
    const done = await (await fetch(`${base}/api/jobs/${id}?wait=1`)).json();
    assert.deepEqual(done, { id, text: 'hello', status: 'done', options: ['hello 1', 'hello 2'] });
  });

  it('returns 404 for unknown jobs', async () => {
    const res = await fetch(`${base}/api/jobs/nope`);
    assert.equal(res.status, 404);
  });
});
