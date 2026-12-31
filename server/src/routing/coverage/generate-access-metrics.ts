import { availableParallelism } from 'node:os';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import {
  AccessBenchmarksSchema,
  dayTypeOf,
  serviceDayTypeOf,
  type AccessBenchmarks,
  type DayBenchmark,
} from '@ksojecki/transport-heat-map-shared';
import { readStoreSha256 } from '../timetable-store/header.ts';
import { readTimetableStore } from '../timetable-store/read.ts';
import type { TimetableStore } from '../timetable-store/load.ts';
import { getTravelAvailability } from './coverage.ts';
import { MINIMUM_TRANSFER, type DayJob } from './access-day-benchmarks.ts';
import { runDayJobs } from './access-day-pool.ts';

const WALK_MINUTES = [5, 10, 15];
const JOURNEY_LIMITS = [20, 30, 60, 90];
const DAY_TYPES = ['workday', 'sunday'] as const;

type DayType = (typeof DAY_TYPES)[number];
type GenerationJob = DayJob & { type: DayType };

export type AccessBenchmarkOptions = {
  storePath: string;
  outputPath: string;
  journeyLimits?: number[];
  dates?: { workday?: string; sunday?: string };
};

function utcWeekday(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

function nextMatchingDate(from: string, matches: (date: string) => boolean): string {
  const date = new Date(`${from}T00:00:00Z`);
  while (!matches(date.toISOString().slice(0, 10))) {
    date.setUTCDate(date.getUTCDate() + 1);
  }
  return date.toISOString().slice(0, 10);
}

/** Workday skips public holidays, which run a Sunday timetable. */
export function pickDefaultDates(from: string): { workday: string; sunday: string } {
  return {
    workday: nextMatchingDate(
      from,
      (date) => utcWeekday(date) === 3 && serviceDayTypeOf(date) === 'workday',
    ),
    sunday: nextMatchingDate(from, (date) => utcWeekday(date) === 0),
  };
}

function defaultDates(store: TimetableStore) {
  const availability = getTravelAvailability(store);
  const today = new Date().toISOString().slice(0, 10);
  const from = availability.start && availability.start > today ? availability.start : today;
  return pickDefaultDates(from);
}

function requireDayType(date: string, type: DayType) {
  if (dayTypeOf(date) !== type) {
    throw new Error(`${date} is not a ${type} date`);
  }
}

function resolveDates(store: TimetableStore, dates: AccessBenchmarkOptions['dates']) {
  const defaults = defaultDates(store);
  const chosen = {
    workday: dates?.workday ?? defaults.workday,
    sunday: dates?.sunday ?? defaults.sunday,
  };
  requireDayType(chosen.workday, 'workday');
  requireDayType(chosen.sunday, 'sunday');
  return chosen;
}

// Jobs come in consecutive workday, sunday pairs, one pair per walk and transfers combination.
function dayJobs(storePath: string, dates: Record<DayType, string>, journeyLimits: number[]) {
  return WALK_MINUTES.flatMap((walkMinutes) =>
    [true, false].flatMap((includeTransfers) =>
      DAY_TYPES.map((type): GenerationJob => ({
        type,
        storePath,
        date: dates[type],
        walkMinutes,
        includeTransfers,
        journeyLimits,
      })),
    ),
  );
}

function assembleVariants(
  jobs: GenerationJob[],
  results: DayBenchmark[][],
  journeyLimits: number[],
): AccessBenchmarks['variants'] {
  const variants: AccessBenchmarks['variants'] = [];
  for (let pair = 0; pair < jobs.length; pair += DAY_TYPES.length) {
    const { walkMinutes, includeTransfers } = jobs[pair];
    journeyLimits.forEach((journeyLimit, index) => {
      variants.push({
        journeyLimit,
        walkMinutes,
        includeTransfers,
        workday: results[pair][index],
        sunday: results[pair + 1][index],
      });
    });
  }
  return variants;
}

export async function generateAccessBenchmarks({
  storePath,
  outputPath,
  journeyLimits = JOURNEY_LIMITS,
  dates,
}: AccessBenchmarkOptions): Promise<void> {
  const storeSha256 = readStoreSha256(storePath);
  const chosen = resolveDates(readTimetableStore(storePath), dates);
  const jobs = dayJobs(storePath, chosen, journeyLimits);
  const results = await runDayJobs(jobs, {
    concurrency: availableParallelism(),
    onFinished: (index) => {
      const { type, date, walkMinutes, includeTransfers } = jobs[index];
      console.log(
        `${date} (${type}) walk ${walkMinutes} min, transfers ${includeTransfers ? 'on' : 'off'} done`,
      );
    },
  });

  const benchmarks = AccessBenchmarksSchema.parse({
    storeSha256,
    minimumTransfer: MINIMUM_TRANSFER,
    dates: chosen,
    variants: assembleVariants(jobs, results, journeyLimits),
  });
  writeFileSync(outputPath, `${JSON.stringify(benchmarks, null, 2)}\n`);
  console.log(`Wrote ${outputPath}`);
}

/** True when the benchmarks file parses and was generated from the store as it is now. */
export function isBenchmarksFresh(storePath: string, benchmarksPath: string): boolean {
  if (!existsSync(benchmarksPath)) {
    return false;
  }
  try {
    const parsed = AccessBenchmarksSchema.safeParse(
      JSON.parse(readFileSync(benchmarksPath, 'utf8')),
    );
    return parsed.success && parsed.data.storeSha256 === readStoreSha256(storePath);
  } catch {
    return false;
  }
}
