import { useQuery } from '@tanstack/react-query';
import { getAccessBenchmark } from '../api';
import type { TravelOptions } from './useTravelOptions';

// Must match the variants the access benchmark generator writes.
const JOURNEY_LIMITS = [20, 30, 60, 90];
const WALK_MINUTES = [5, 10, 15];

export function hasAccessBenchmarkVariant(journeyLimit: number, walkMinutes: number): boolean {
  return JOURNEY_LIMITS.includes(journeyLimit) && WALK_MINUTES.includes(walkMinutes);
}

/**
 * Benchmark for the same settings, null when there is none, undefined while loading. Benchmarks assume rail on and ignore minimumTransfer,
 * so no request is made for other settings.
 */
export function useAccessBenchmark(options: TravelOptions) {
  const { journeyLimit, walkMinutes, includeTransfers, includeRail } = options;
  const query = useQuery({
    queryKey: [
      'transport-heat-map',
      'access-benchmark',
      journeyLimit,
      walkMinutes,
      includeTransfers,
    ],
    queryFn: ({ signal }) =>
      getAccessBenchmark({ journeyLimit, walkMinutes, includeTransfers }, signal),
    enabled: includeRail && hasAccessBenchmarkVariant(journeyLimit, walkMinutes),
    // Precomputed from the timetable store, which changes only on a database refresh.
    staleTime: 60 * 60 * 1000,
    retry: false,
  });
  // undefined while the request is in flight, so the UI shows no "no comparison" note too early.
  return query.isLoading ? undefined : (query.data ?? null);
}
