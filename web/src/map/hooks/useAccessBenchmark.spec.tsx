import type { ReactNode } from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultTravelOptions } from './useTravelOptions';
import { hasAccessBenchmarkVariant, useAccessBenchmark } from './useAccessBenchmark';

const body = {
  minimumTransfer: 2,
  dates: { workday: '2030-01-02', sunday: '2030-01-06' },
  journeyLimit: 30,
  walkMinutes: 5,
  includeTransfers: true,
  workday: summary(4),
  sunday: summary(3),
};

function summary(areaKm2: number) {
  return {
    best: { name: 'Wrzeszcz', city: 'Gdańsk', areaKm2, districtsReached: 2, bestTime: '08:00' },
    average: { areaKm2, districtsReached: 2 },
    districtCount: 40,
  };
}

function wrapper({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      {children}
    </QueryClientProvider>
  );
}

describe('hasAccessBenchmarkVariant', () => {
  it('accepts only the precomputed journey limits and walk times', () => {
    expect(hasAccessBenchmarkVariant(30, 5)).toBe(true);
    expect(hasAccessBenchmarkVariant(45, 5)).toBe(false);
    expect(hasAccessBenchmarkVariant(30, 20)).toBe(false);
  });
});

describe('useAccessBenchmark', () => {
  const options = { ...defaultTravelOptions(), journeyLimit: 30, walkMinutes: 5 };
  let fetchMock: ReturnType<typeof vi.fn<typeof fetch>>;

  beforeEach(() => {
    fetchMock = vi.fn<typeof fetch>(async () => Response.json(body));
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => vi.unstubAllGlobals());

  it('requests the variant for the settings and returns the parsed response', async () => {
    const { result } = renderHook(() => useAccessBenchmark(options), { wrapper });

    await waitFor(() => expect(result.current).toEqual(body));
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/access-benchmarks?journeyLimit=30&walkMinutes=5&includeTransfers=true',
      expect.anything(),
    );
  });

  it('returns null without an error when no variant exists (404)', async () => {
    fetchMock.mockResolvedValue(Response.json({ error: 'missing' }, { status: 404 }));
    const { result } = renderHook(() => useAccessBenchmark(options), { wrapper });

    expect(result.current).toBeUndefined();
    await waitFor(() => expect(result.current).toBeNull());
  });

  it('does not fetch without rail or for settings with no variant', () => {
    const { result: noRail } = renderHook(
      () => useAccessBenchmark({ ...options, includeRail: false }),
      { wrapper },
    );
    const { result: noVariant } = renderHook(
      () => useAccessBenchmark({ ...options, journeyLimit: 45 }),
      { wrapper },
    );

    expect(noRail.current).toBeNull();
    expect(noVariant.current).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('ignores minimumTransfer, which the benchmark does not depend on', async () => {
    const { result } = renderHook(() => useAccessBenchmark({ ...options, minimumTransfer: 5 }), {
      wrapper,
    });

    await waitFor(() => expect(result.current).toEqual(body));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
