import {
  accessFor,
  dayTypeOf,
  TRICITY_DISTRICTS,
  type AccessBenchmarkResponse,
} from '@ksojecki/transport-heat-map-shared';
import type { ReadyCoverage } from './components/ResultSummary';
import type { TravelOptions } from './hooks/useTravelOptions';

type DayType = 'workday' | 'sunday';

export interface AccessComparison {
  dayType: DayType;
  best: AccessBenchmarkResponse[DayType]['best'];
  average: AccessBenchmarkResponse[DayType]['average'];
  benchmarkDate: string;
  /** Ratios are null when the benchmark denominator is zero. */
  areaVsAverage: number | null;
  areaShareOfBest: number | null;
  districtsVsAverage: number | null;
  districtsShareOfBest: number | null;
}

export interface AccessSummary {
  areaKm2: number;
  districtsReached: number;
  districtCount: number;
  comparison: AccessComparison | null;
}

const ratio = (value: number, denominator: number) =>
  denominator > 0 ? value / denominator : null;

/** Own reach for the search, compared with the precomputed benchmark when one applies. */
export function summarizeAccess(
  ready: ReadyCoverage,
  options: TravelOptions,
  benchmark: AccessBenchmarkResponse | null,
): AccessSummary {
  // Without origin stops nothing is reachable; the origin circle alone does not count.
  const own =
    ready.data.status === 'ok'
      ? accessFor(ready.data, options.walkMinutes, TRICITY_DISTRICTS)
      : { areaKm2: 0, districtsReached: 0 };
  const areaKm2 = Math.round(own.areaKm2 * 10) / 10;
  const dayType = dayTypeOf(options.date);
  const comparison =
    benchmark && dayType && options.includeRail
      ? compare(benchmark, dayType, { areaKm2, districtsReached: own.districtsReached })
      : null;
  return {
    areaKm2,
    districtsReached: own.districtsReached,
    districtCount: TRICITY_DISTRICTS.length,
    comparison,
  };
}

function compare(
  benchmark: AccessBenchmarkResponse,
  dayType: DayType,
  own: { areaKm2: number; districtsReached: number },
): AccessComparison {
  const day = benchmark[dayType];
  return {
    dayType,
    best: day.best,
    average: day.average,
    benchmarkDate: benchmark.dates[dayType],
    areaVsAverage: ratio(own.areaKm2, day.average.areaKm2),
    areaShareOfBest: ratio(own.areaKm2, day.best.areaKm2),
    districtsVsAverage: ratio(own.districtsReached, day.average.districtsReached),
    districtsShareOfBest: ratio(own.districtsReached, day.best.districtsReached),
  };
}
