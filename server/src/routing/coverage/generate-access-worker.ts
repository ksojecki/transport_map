import { parentPort, workerData } from 'node:worker_threads';
import { readTimetableStore } from '../timetable-store/read.ts';
import { dayBenchmarks, type DayJob } from './access-day-benchmarks.ts';

const job = workerData as DayJob;
const store = readTimetableStore(job.storePath);
parentPort!.postMessage(
  dayBenchmarks(store, job.date, job.walkMinutes, job.includeTransfers, job.journeyLimits),
);
