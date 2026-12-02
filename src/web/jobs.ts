import { randomUUID } from 'node:crypto';
import { ImproveError } from '../core/index.ts';

export type JobState =
  | { status: 'pending' }
  | { status: 'done'; options: string[] }
  | { status: 'error'; message: string; retryable: boolean };

export interface Job {
  id: string;
  text: string;
  state: JobState;
  settled: Promise<void>;
}

export type Improver = (text: string) => Promise<string[]>;

export interface JobStore {
  create(text: string): Job;
  get(id: string): Job | undefined;
  retry(id: string): Job | undefined;
}

function errorState(err: unknown): JobState {
  if (err instanceof ImproveError) return { status: 'error', message: err.message, retryable: err.retryable };
  return { status: 'error', message: err instanceof Error ? err.message : String(err), retryable: true };
}

export function createJobStore(improve: Improver, ttlMs: number): JobStore {
  const jobs = new Map<string, Job>();

  function run(job: Job): void {
    job.state = { status: 'pending' };
    job.settled = improve(job.text).then(
      (options) => {
        job.state = { status: 'done', options };
      },
      (err) => {
        job.state = errorState(err);
        if (!(err instanceof ImproveError) || err.kind !== 'empty-input') console.error(`job ${job.id} failed:`, err);
      },
    );
  }

  return {
    create(text) {
      const job: Job = { id: randomUUID(), text, state: { status: 'pending' }, settled: Promise.resolve() };
      jobs.set(job.id, job);
      setTimeout(() => jobs.delete(job.id), ttlMs).unref();
      run(job);
      return job;
    },
    get: (id) => jobs.get(id),
    retry(id) {
      const job = jobs.get(id);
      if (job && job.state.status !== 'pending') run(job);
      return job;
    },
  };
}
