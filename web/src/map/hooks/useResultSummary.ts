import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { CoverageResponse } from '@ksojecki/transport-heat-map-shared';
import type { accessByPlace } from '@ksojecki/transport-heat-map-shared/places';
import { useAccessBenchmark } from './useAccessBenchmark';
import type { CoverageState } from './useCoverage';
import type { TravelOptions } from './useTravelOptions';

export type PlaceAccess = ReturnType<typeof accessByPlace>;

/**
 * Reach per place for a result: `undefined` while loading, `null` when the boundaries cannot be
 * loaded. The boundaries are a separate chunk, fetched with the first result.
 */
function usePlaceReach(response: CoverageResponse | null): PlaceAccess | null | undefined {
  const query = useQuery({
    queryKey: ['transport-heat-map', 'places'],
    queryFn: () => import('@ksojecki/transport-heat-map-shared/places'),
    enabled: response !== null,
    staleTime: Infinity,
    gcTime: Infinity,
    retry: false,
  });
  const places = query.data;
  const reach = useMemo(
    () =>
      places && response ? places.accessByPlace(response, places.PLACE_BOUNDARIES) : undefined,
    [places, response],
  );

  return query.isError ? null : reach;
}

/** What the desktop card and the phone sheet need to summarise the current result. */
export function useResultSummary(state: CoverageState, options: TravelOptions) {
  const ready = state.phase === 'ready' ? state : null;
  const benchmark = useAccessBenchmark(options);
  const places = usePlaceReach(ready?.data ?? null);

  return { benchmark, options, places, ready };
}
