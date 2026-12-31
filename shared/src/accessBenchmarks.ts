import { z } from 'zod';
import { serviceDayTypeOf } from './dayType.js';

const AccessValueSchema = z.object({
  areaKm2: z.number(),
  districtsReached: z.number(),
  /** Departure (HH:MM) that gave the largest reachable area. */
  bestTime: z.string(),
});

const DistrictAccessSchema = AccessValueSchema.extend({
  name: z.string(),
  city: z.string(),
});

const DayBenchmarkSchema = z.object({
  districts: z.array(DistrictAccessSchema),
  best: DistrictAccessSchema,
  average: z.object({ areaKm2: z.number(), districtsReached: z.number() }),
});

export const AccessBenchmarksSchema = z.object({
  /** SHA-256 from the timetable store header; benchmarks are stale when it no longer matches. */
  storeSha256: z.string(),
  minimumTransfer: z.number(),
  dates: z.object({ workday: z.string(), sunday: z.string() }),
  variants: z.array(
    z.object({
      journeyLimit: z.number(),
      walkMinutes: z.number(),
      includeTransfers: z.boolean(),
      workday: DayBenchmarkSchema,
      sunday: DayBenchmarkSchema,
    }),
  ),
});

/** Per-variant view for the API: the best district and averages, without the per-district list. */
const DayBenchmarkSummarySchema = z.object({
  best: DistrictAccessSchema,
  average: DayBenchmarkSchema.shape.average,
  districtCount: z.number(),
});

export const AccessBenchmarkQuerySchema = z.object({
  journeyLimit: z.coerce.number(),
  walkMinutes: z.coerce.number(),
  includeTransfers: z.enum(['true', 'false']).transform((value) => value === 'true'),
});

export const AccessBenchmarkResponseSchema = z.object({
  minimumTransfer: z.number(),
  dates: z.object({ workday: z.string(), sunday: z.string() }),
  journeyLimit: z.number(),
  walkMinutes: z.number(),
  includeTransfers: z.boolean(),
  workday: DayBenchmarkSummarySchema,
  sunday: DayBenchmarkSummarySchema,
});

export type AccessValue = z.infer<typeof AccessValueSchema>;
export type DistrictAccess = z.infer<typeof DistrictAccessSchema>;
export type DayBenchmark = z.infer<typeof DayBenchmarkSchema>;
export type AccessBenchmarks = z.infer<typeof AccessBenchmarksSchema>;
export type AccessBenchmarkQuery = z.infer<typeof AccessBenchmarkQuerySchema>;
export type AccessBenchmarkResponse = z.infer<typeof AccessBenchmarkResponseSchema>;

/** Returns the variant matching the query exactly, without its per-district list. */
export function pickAccessBenchmark(
  benchmarks: AccessBenchmarks,
  query: AccessBenchmarkQuery,
): AccessBenchmarkResponse | undefined {
  const variant = benchmarks.variants.find(
    (candidate) =>
      candidate.journeyLimit === query.journeyLimit &&
      candidate.walkMinutes === query.walkMinutes &&
      candidate.includeTransfers === query.includeTransfers,
  );
  if (!variant) {
    return undefined;
  }
  return {
    minimumTransfer: benchmarks.minimumTransfer,
    dates: benchmarks.dates,
    journeyLimit: variant.journeyLimit,
    walkMinutes: variant.walkMinutes,
    includeTransfers: variant.includeTransfers,
    workday: summarizeDay(variant.workday),
    sunday: summarizeDay(variant.sunday),
  };
}

function summarizeDay(day: DayBenchmark): z.infer<typeof DayBenchmarkSummarySchema> {
  return { best: day.best, average: day.average, districtCount: day.districts.length };
}

/**
 * Workday for Monday to Friday that is not a public holiday, sunday for Sundays and holidays;
 * Saturday and invalid dates give null because they are not benchmarked.
 */
export function dayTypeOf(date: string): 'workday' | 'sunday' | null {
  if (Number.isNaN(new Date(`${date}T00:00:00Z`).getTime())) {
    return null;
  }
  const type = serviceDayTypeOf(date);
  return type === 'saturday' ? null : type;
}
