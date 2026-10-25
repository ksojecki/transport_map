import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CoverageRequestSchema,
  deriveCoverageAtJourneyLimit,
  type CoverageRequest,
  type CoverageResponse,
} from '@ksojecki/transport-heat-map-routing-shared';
import { calculateCoverage, type AddressPoint } from '../api';
import type { TravelOptions } from './useTravelOptions';

export type CoverageState =
  | { phase: 'idle' }
  | { phase: 'needAddress' }
  | { phase: 'invalid' }
  | { phase: 'loading' }
  | {
      phase: 'ready';
      data: CoverageResponse;
      includeTransfers: boolean;
      origin: AddressPoint;
    }
  | { phase: 'error'; error: unknown };

export const CALCULATION_DELAY_MS = 300;

type Prepared = { origin: AddressPoint; request: CoverageRequest } | { state: CoverageState };

function prepareRequest(point: AddressPoint | null, options: TravelOptions): Prepared {
  if (!point) {
    return { state: { phase: 'needAddress' } };
  }

  const request = CoverageRequestSchema.safeParse({
    latitude: point.latitude,
    longitude: point.longitude,
    ...options,
  });
  return request.success
    ? { origin: point, request: request.data }
    : { state: { phase: 'invalid' } };
}

function getCoverageState(
  point: AddressPoint | null,
  prepared: Prepared,
  settled: Prepared | null,
  query: ReturnType<typeof useCoverageQuery>,
): CoverageState {
  if (!point || !settled) {
    return { phase: 'idle' };
  }
  if ('state' in settled) {
    return settled.state;
  }
  if (prepared !== settled) {
    return { phase: 'loading' };
  }
  if (query.isPending || query.isFetching) {
    return { phase: 'loading' };
  }
  if (query.isError) {
    return { phase: 'error', error: query.error };
  }
  return {
    phase: 'ready',
    data: query.data,
    includeTransfers: settled.request.includeTransfers,
    origin: settled.origin,
  };
}

function useCoverageQuery(request: CoverageRequest | null) {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: ['transport-heat-map', 'coverage', request],
    queryFn: ({ signal }) => {
      const cached = queryClient
        .getQueriesData<CoverageResponse>({ queryKey: ['transport-heat-map', 'coverage'] })
        .flatMap(([key, data]) => {
          const candidate = key[2] as CoverageRequest | undefined;
          const updatedAt = queryClient.getQueryState(key)?.dataUpdatedAt ?? 0;
          return data &&
            candidate &&
            Date.now() - updatedAt < 2 * 60 * 1000 &&
            candidate.journeyLimit > request!.journeyLimit &&
            Object.keys(request!).every(
              (field) =>
                field === 'journeyLimit' ||
                candidate[field as keyof CoverageRequest] ===
                  request![field as keyof CoverageRequest],
            )
            ? [{ candidate, data }]
            : [];
        })[0];
      return cached
        ? deriveCoverageAtJourneyLimit(cached.data, request!.journeyLimit, request!.walkMinutes)
        : calculateCoverage(request!, signal);
    },
    enabled: request !== null,
    staleTime: 2 * 60 * 1000,
    retry: false,
  });
}

/** Calculates coverage after the form values have settled for 300 ms. */
export function useCoverage(point: AddressPoint | null, options: TravelOptions) {
  const prepared = useMemo(() => prepareRequest(point, options), [options, point]);
  const [settled, setSettled] = useState<Prepared | null>(null);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!point) {
      void queryClient.cancelQueries({ queryKey: ['transport-heat-map', 'coverage'] });
      return undefined;
    }
    const timer = setTimeout(() => setSettled(prepared), CALCULATION_DELAY_MS);
    return () => {
      clearTimeout(timer);
      void queryClient.cancelQueries({ queryKey: ['transport-heat-map', 'coverage'] });
    };
  }, [point, prepared, queryClient]);

  const request = settled && 'request' in settled ? settled.request : null;
  const query = useCoverageQuery(request);
  return { state: getCoverageState(point, prepared, settled, query) };
}
