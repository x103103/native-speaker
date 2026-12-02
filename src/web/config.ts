export const HOST = '127.0.0.1';
export const PORT = Number(process.env.IMPROVE_TEXT_PORT ?? 47321);
export const JOB_TTL_MS = 30 * 60_000;
export const LONG_POLL_MS = 25_000;
export const MAX_TEXT_BYTES = 100_000;
export const CLIENT_HEADER = 'x-improve-text';
