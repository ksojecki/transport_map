import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CoverageRequestSchema,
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

async function fetchState(
  request: CoverageRequest,
  origin: AddressPoint,
  signal: AbortSignal,
): Promise<CoverageState> {
  try {
    const data = await calculateCoverage(request, signal);
    return { phase: 'ready', data, includeTransfers: request.includeTransfers, origin };
  } catch (error) {
    return { phase: 'error', error };
  }
}

/**
 * Calculates coverage for the address and options. Changes trigger a debounced
 * recalculation; superseded requests are aborted and their results ignored.
 */
export function useCoverage(point: AddressPoint | null, options: TravelOptions) {
  const [state, setState] = useState<CoverageState>({ phase: 'idle' });
  const controller = useRef<AbortController | undefined>(undefined);

  const calculate = useCallback(async () => {
    controller.current?.abort();
    const prepared = prepareRequest(point, options);
    if ('state' in prepared) {
      setState(prepared.state);
      return;
    }

    const current = new AbortController();
    controller.current = current;
    setState({ phase: 'loading' });
    const next = await fetchState(prepared.request, prepared.origin, current.signal);
    if (!current.signal.aborted) {
      setState(next);
    }
  }, [options, point]);

  useEffect(() => {
    if (!point) {
      return undefined;
    }

    const timer = setTimeout(() => void calculate(), CALCULATION_DELAY_MS);
    return () => {
      clearTimeout(timer);
      controller.current?.abort();
    };
  }, [calculate, point]);

  return {
    calculate,
    state: !point && state.phase === 'loading' ? { phase: 'idle' as const } : state,
  };
}
