import { EventEmitter } from 'node:events';
import type { Worker } from 'node:worker_threads';
import type { DayBenchmark } from '@ksojecki/transport-heat-map-shared';
import { expect, test, vi } from 'vitest';
import type { DayJob } from './access-day-benchmarks.ts';
import { runDayJobs } from './access-day-pool.ts';

const job = (date: string): DayJob => ({
  storePath: 'timetable.bin',
  date,
  walkMinutes: 5,
  includeTransfers: true,
  journeyLimits: [20],
});

// Stands in for a benchmark result: the pool only moves results around, it never reads them.
const resultFor = (date: string) => [{ date }] as unknown as DayBenchmark[];

test('keeps results in job order and never runs more workers than the concurrency', async () => {
  const jobs = [job('a'), job('b'), job('c'), job('d')];
  const delays: Record<string, number> = { a: 30, b: 1, c: 10, d: 1 };
  let running = 0;
  let peak = 0;
  const finished: number[] = [];
  const startWorker = (current: DayJob) => {
    const worker = new EventEmitter();
    running += 1;
    peak = Math.max(peak, running);
    setTimeout(() => {
      running -= 1;
      worker.emit('message', resultFor(current.date));
      worker.emit('exit', 0);
    }, delays[current.date]);
    return worker as unknown as Worker;
  };

  const results = await runDayJobs(jobs, {
    concurrency: 2,
    startWorker,
    onFinished: (index) => finished.push(index),
  });

  expect(results).toEqual(jobs.map(({ date }) => resultFor(date)));
  expect(peak).toBe(2);
  expect(finished).toHaveLength(jobs.length);
});

test('rejects the whole run on a worker error and terminates the other workers', async () => {
  const jobs = [job('a'), job('b'), job('c')];
  const workers: Array<{ date: string; terminate: ReturnType<typeof vi.fn> }> = [];
  const startWorker = (current: DayJob) => {
    const worker = Object.assign(new EventEmitter(), {
      terminate: vi.fn(async () => {
        worker.emit('exit', 1);
        return 1;
      }),
    });
    workers.push({ date: current.date, terminate: worker.terminate });
    if (current.date === 'b') {
      setImmediate(() => worker.emit('error', new Error('boom')));
    }
    return worker as unknown as Worker;
  };

  await expect(runDayJobs(jobs, { concurrency: 2, startWorker })).rejects.toThrow('boom');

  // Job c never starts once b fails; the still-running a is terminated with b.
  expect(workers.map(({ date }) => date)).toEqual(['a', 'b']);
  for (const { terminate } of workers) {
    expect(terminate).toHaveBeenCalledTimes(1);
  }
});

test('rejects when a worker exits non-zero without reporting', async () => {
  const startWorker = () => {
    const worker = new EventEmitter();
    setImmediate(() => worker.emit('exit', 3));
    return worker as unknown as Worker;
  };

  await expect(runDayJobs([job('a')], { concurrency: 1, startWorker })).rejects.toThrow(
    'exited with code 3',
  );
});
