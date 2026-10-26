import type Database from 'better-sqlite3';
import { calculateCoverage } from './routing.ts';
import type { TimetableStore } from './timetable-store.ts';

type CoverageInput = Parameters<typeof calculateCoverage>[1];
export type GoldenCase = { name: string; input: CoverageInput };
export type GoldenDates = {
  main: string;
  previousDay: string;
  exceptions: string;
};

const origins = [
  ['gdansk', 54.344, 18.6404],
  ['sparse', 54.25, 18.6404],
  ['gdynia', 54.5189, 18.5305],
] as const;
const timeLimits = [
  ['08:00', 20],
  ['08:00', 60],
  ['08:00', 90],
  ['23:30', 60],
  ['00:10', 45],
  ['12:00', 30],
] as const;

export function buildCases(dates: GoldenDates): GoldenCase[] {
  const base = { walkMinutes: 5, minimumTransfer: 2 };
  const cases: GoldenCase[] = origins.flatMap(([origin, latitude, longitude]) =>
    timeLimits.flatMap(([time, journeyLimit]) =>
      [true, false].flatMap((includeTransfers) =>
        [true, false].map((includeRail) => ({
          name: `${origin}-${time}-${journeyLimit}-t${+includeTransfers}-r${+includeRail}`,
          input: {
            ...base,
            latitude,
            longitude,
            date: dates.main,
            time,
            journeyLimit,
            includeTransfers,
            includeRail,
          },
        })),
      ),
    ),
  );
  const gdynia = {
    ...base,
    latitude: 54.5189,
    longitude: 18.5305,
    includeTransfers: true,
  };
  // Early morning on the first date pulls in >=24:00 trips from the previous service day.
  cases.push({
    name: 'previous-day-offset',
    input: {
      ...gdynia,
      date: dates.previousDay,
      time: '00:00',
      journeyLimit: 60,
    },
  });
  cases.push({
    name: 'calendar-exceptions',
    input: {
      ...gdynia,
      date: dates.exceptions,
      time: '08:00',
      journeyLimit: 60,
    },
  });
  return cases;
}

/** Canonical JSON per case; opens a fresh handle per case (caches are keyed by handle); an optional prebuilt store avoids rebuilding it each time. */
export function runMatrix(
  openDb: () => Database.Database,
  cases: GoldenCase[],
  store?: TimetableStore,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const { name, input } of cases) {
    const db = openDb();
    try {
      out[name] = JSON.stringify(calculateCoverage(db, input, store));
    } finally {
      db.close();
    }
  }
  return out;
}

export function summarize(json: string): {
  status: string;
  destinations: number;
} {
  const result = JSON.parse(json) as {
    status: string;
    destinations?: unknown[];
  };
  return {
    status: result.status,
    destinations: result.destinations?.length ?? 0,
  };
}
