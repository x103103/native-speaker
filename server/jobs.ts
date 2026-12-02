import { randomUUID } from 'node:crypto';

export type JobState =
  | { status: 'pending' }
  | { status: 'done'; options: string[] }
  | { status: 'error'; message: string };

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

function messageOf(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

export function createJobStore(improve: Improver, ttlMs: number): JobStore {
  const jobs = new Map<string, Job>();

  function run(job: Job): void {
    if (!job.text.trim()) {
      job.state = { status: 'error', message: 'No text was selected.' };
      job.settled = Promise.resolve();
      return;
    }
    job.state = { status: 'pending' };
    job.settled = improve(job.text).then(
      (options) => {
        job.state = { status: 'done', options };
      },
      (err) => {
        console.error(`job ${job.id} failed: ${messageOf(err)}`);
        job.state = { status: 'error', message: messageOf(err) };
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
