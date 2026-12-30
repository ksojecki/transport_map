import {
  accessFor,
  dayTypeOf,
  TRICITY_DISTRICTS,
  type AccessBenchmarkResponse,
} from '@ksojecki/transport-heat-map-shared';
import type { PlaceReach } from '@ksojecki/transport-heat-map-shared/places';
import type { ReadyCoverage } from './components/ResultSummary';
import type { TravelOptions } from './hooks/useTravelOptions';

type DayType = 'workday' | 'sunday';

const TRICITY_TOWNS = ['Gdańsk', 'Gdynia', 'Sopot'];

export interface TricityComparison {
  dayType: DayType;
  best: AccessBenchmarkResponse[DayType]['best'];
  average: AccessBenchmarkResponse[DayType]['average'];
  benchmarkDate: string;
  /** The result's own reach inside the Tricity box. */
  areaKm2: number;
  districtsReached: number;
  districtCount: number;
  /** Ratios are null when the benchmark denominator is zero. */
  areaVsAverage: number | null;
  areaShareOfBest: number | null;
  districtsVsAverage: number | null;
  districtsShareOfBest: number | null;
}

const ratio = (value: number, denominator: number) =>
  denominator > 0 ? value / denominator : null;

/**
 * Own reach against the precomputed benchmark, or null when the start is not in a Tricity town or no
 * benchmark applies.
 */
export function compareWithTricity(
  ready: ReadyCoverage,
  options: TravelOptions,
  benchmark: AccessBenchmarkResponse | null,
  ownPlace: PlaceReach | null,
): TricityComparison | null {
  const dayType = dayTypeOf(options.date);
  const inTricity = ownPlace?.kind === 'town' && TRICITY_TOWNS.includes(ownPlace.name);

  if (!inTricity || !benchmark || !dayType || !options.includeRail) {
    return null;
  }

  // Without origin stops nothing is reachable; the origin circle alone does not count.
  const own =
    ready.data.status === 'ok'
      ? accessFor(ready.data, TRICITY_DISTRICTS)
      : { areaKm2: 0, districtsReached: 0 };

  return compare(benchmark, dayType, {
    areaKm2: Math.round(own.areaKm2 * 10) / 10,
    districtsReached: own.districtsReached,
  });
}

function compare(
  benchmark: AccessBenchmarkResponse,
  dayType: DayType,
  own: { areaKm2: number; districtsReached: number },
): TricityComparison {
  const day = benchmark[dayType];
  return {
    ...own,
    districtCount: TRICITY_DISTRICTS.length,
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
