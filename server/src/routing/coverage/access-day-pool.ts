import { availableParallelism } from 'node:os';
import { Worker } from 'node:worker_threads';
import type { DayBenchmark } from '@ksojecki/transport-heat-map-shared';
import type { DayJob } from './access-day-benchmarks.ts';

type StartWorker = (job: DayJob) => Worker;

// The .ts source runs under type stripping; the built dist runs the emitted .js sibling.
const workerUrl = new URL(
  `./generate-access-worker${import.meta.url.endsWith('.ts') ? '.ts' : '.js'}`,
  import.meta.url,
);

const startDayWorker: StartWorker = (job) => new Worker(workerUrl, { workerData: job });

type PoolOptions = {
  concurrency?: number;
  startWorker?: StartWorker;
  onFinished?: (index: number) => void;
};

/** Runs one worker per job, at most `concurrency` at once; results keep the order of `jobs`. */
export async function runDayJobs(
  jobs: DayJob[],
  {
    concurrency = availableParallelism(),
    startWorker = startDayWorker,
    onFinished,
  }: PoolOptions = {},
): Promise<DayBenchmark[][]> {
  const results: DayBenchmark[][] = [];
  const running = new Set<Worker>();
  let next = 0;
  let failed = false;

  const runJob = (job: DayJob) =>
    new Promise<DayBenchmark[]>((resolve, reject) => {
      const worker = startWorker(job);
      running.add(worker);
      worker.once('message', (result: DayBenchmark[]) => resolve(result));
      worker.once('error', reject);
      worker.once('exit', (code) => {
        running.delete(worker);
        reject(
          new Error(`Access worker for ${job.date} exited with code ${code} before reporting`),
        );
      });
    });

  const runLane = async (): Promise<void> => {
    while (!failed && next < jobs.length) {
      const index = next++;
      results[index] = await runJob(jobs[index]);
      onFinished?.(index);
    }
  };

  try {
    await Promise.all(Array.from({ length: Math.min(concurrency, jobs.length) }, runLane));
  } catch (error) {
    failed = true;
    await Promise.allSettled([...running].map((worker) => worker.terminate()));
    throw error;
  }
  return results;
}
