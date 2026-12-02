import { createServer } from 'node:http';
import { join } from 'node:path';
import { improveText } from '../core/index.ts';
import { createApp } from './app.ts';
import { HOST, JOB_TTL_MS, LONG_POLL_MS, PORT } from './config.ts';
import { createJobStore } from './jobs.ts';

const app = createApp({
  jobs: createJobStore((text) => improveText(text), JOB_TTL_MS),
  publicDir: join(import.meta.dirname, 'public'),
  longPollMs: LONG_POLL_MS,
});

createServer(app).listen(PORT, HOST, () => {
  console.log(`Improve Text listening on http://${HOST}:${PORT}`);
});
