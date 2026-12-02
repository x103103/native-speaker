import type { IncomingMessage, ServerResponse } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { CLIENT_HEADER, MAX_TEXT_BYTES } from './config.ts';
import type { Job, JobStore } from './jobs.ts';

export interface AppOptions {
  jobs: JobStore;
  publicDir: string;
  longPollMs: number;
}

const STATIC_FILES: Record<string, { file: string; type: string }> = {
  '/app.js': { file: 'app.js', type: 'text/javascript; charset=utf-8' },
  '/styles.css': { file: 'styles.css', type: 'text/css; charset=utf-8' },
};
const PAGE = { file: 'index.html', type: 'text/html; charset=utf-8' };
const LOCAL_HOSTNAMES = new Set(['127.0.0.1', 'localhost']);

class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function send(res: ServerResponse, status: number, body: string, type = 'text/plain; charset=utf-8'): void {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(body);
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  send(res, status, JSON.stringify(body), 'application/json; charset=utf-8');
}

// Rejects DNS-rebinding requests: a page on another domain resolving to 127.0.0.1 still sends its own Host.
function isLocalHost(req: IncomingMessage): boolean {
  const host = req.headers.host ?? '';
  const hostname = host.replace(/:\d+$/, '');
  return LOCAL_HOSTNAMES.has(hostname);
}

// A custom header forces a CORS preflight that this server never answers, so other sites can't start jobs.
function assertTrustedClient(req: IncomingMessage): void {
  if (req.headers[CLIENT_HEADER] !== '1') throw new HttpError(403, 'Forbidden');
}

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_TEXT_BYTES) throw new HttpError(413, 'Text is too long');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function jobView(job: Job) {
  return { id: job.id, text: job.text, ...job.state };
}

async function waitForSettle(job: Job, ms: number): Promise<void> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<void>((resolve) => (timer = setTimeout(resolve, ms)));
  await Promise.race([job.settled, timeout]);
  clearTimeout(timer);
}

export function createApp({ jobs, publicDir, longPollMs }: AppOptions) {
  async function serveFile(res: ServerResponse, entry: { file: string; type: string }): Promise<void> {
    send(res, 200, await readFile(join(publicDir, entry.file), 'utf8'), entry.type);
  }

  async function route(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (!isLocalHost(req)) throw new HttpError(403, 'Forbidden');

    const url = new URL(req.url ?? '/', 'http://localhost');
    const path = url.pathname;
    const method = req.method ?? 'GET';

    if (method === 'GET' && (path === '/' || /^\/j\/[\w-]+$/.test(path))) return serveFile(res, PAGE);
    if (method === 'GET' && STATIC_FILES[path]) return serveFile(res, STATIC_FILES[path]);
    if (method === 'GET' && path === '/health') return send(res, 200, 'ok');

    if (method === 'POST' && path === '/api/jobs') {
      assertTrustedClient(req);
      const job = jobs.create(await readBody(req));
      return send(res, 201, job.id);
    }

    const jobMatch = path.match(/^\/api\/jobs\/([\w-]+)(\/retry)?$/);
    if (jobMatch) {
      const [, id, retry] = jobMatch;
      if (method === 'POST' && retry) {
        assertTrustedClient(req);
        const job = jobs.retry(id);
        if (!job) throw new HttpError(404, 'This request has expired. Run Improve Text again.');
        return sendJson(res, 202, jobView(job));
      }
      if (method === 'GET' && !retry) {
        const job = jobs.get(id);
        if (!job) throw new HttpError(404, 'This request has expired. Run Improve Text again.');
        if (job.state.status === 'pending' && url.searchParams.has('wait')) await waitForSettle(job, longPollMs);
        return sendJson(res, 200, jobView(job));
      }
    }

    throw new HttpError(404, 'Not found');
  }

  return (req: IncomingMessage, res: ServerResponse): void => {
    route(req, res).catch((err: unknown) => {
      if (err instanceof HttpError) return send(res, err.status, err.message);
      console.error(err);
      send(res, 500, 'Internal error');
    });
  };
}
