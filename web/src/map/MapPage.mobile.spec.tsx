import { screen, waitFor } from '@testing-library/react';
import type * as api from './api';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ADDRESS_HISTORY_KEY } from './hooks/addressHistory';
import {
  home,
  calculateCoverage,
  coverageResponse,
  renderPage,
  resetApiMocks,
  setDateAndTime,
} from './map-page-fixtures.test-utils';

vi.mock('./components/CoverageMap', () => ({
  CoverageMap: () => <div data-testid="map" />,
}));
vi.mock('./api', async (importOriginal) => ({
  ...(await importOriginal<typeof api>()),
  calculateCoverage: vi.fn<typeof api.calculateCoverage>(),
  getAvailability: vi.fn<typeof api.getAvailability>(),
  searchAddresses: vi.fn<typeof api.searchAddresses>(),
  suggestAddresses: vi.fn<typeof api.suggestAddresses>(),
  getAccessBenchmark: vi.fn<typeof api.getAccessBenchmark>(),
}));

function mediaQueryList(query: string): MediaQueryList {
  return {
    matches: false,
    media: query,
    addEventListener: vi.fn<MediaQueryList['addEventListener']>(),
    removeEventListener: vi.fn<MediaQueryList['removeEventListener']>(),
  } as unknown as MediaQueryList;
}

/** Reports every media query as not matching, i.e. a viewport below the `lg` breakpoint. */
function stubMobileViewport() {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: vi.fn<(query: string) => MediaQueryList>(mediaQueryList),
  });
}

describe('MapPage on a phone', () => {
  beforeEach(() => {
    resetApiMocks();
    stubMobileViewport();
  });

  afterEach(() => {
    localStorage.clear();
    Reflect.deleteProperty(window, 'matchMedia');
  });

  it('keeps the address form in a bottom sheet that is open until a search succeeds', async () => {
    localStorage.setItem(ADDRESS_HISTORY_KEY, JSON.stringify([home]));
    renderPage();

    const toggle = screen.getByRole('button', { name: 'Search options' });
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(screen.queryByRole('link', { name: 'Leaflet' })).toBeNull();
    expect(screen.getAllByLabelText('Address')).toHaveLength(1);

    await setDateAndTime();

    await waitFor(() => expect(calculateCoverage).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(toggle.getAttribute('aria-expanded')).toBe('false'));
    expect(screen.getAllByLabelText('Address')).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Leaflet' })).toBeTruthy();
    expect(toggle.getAttribute('aria-describedby')).toBeTruthy();
    expect(await screen.findByText(/^\d+(\.\d)? km²$/)).toBeTruthy();
    expect(screen.getByText(/of the town’s area$/)).toBeTruthy();
    expect(screen.getAllByText('30 min').length).toBeGreaterThan(0);
  });

  it('collapses the sheet and reports zero reachable stops in its header', async () => {
    localStorage.setItem(ADDRESS_HISTORY_KEY, JSON.stringify([home]));
    calculateCoverage.mockResolvedValue(coverageResponse({ status: 'no_origin_stops' }));
    renderPage();
    await setDateAndTime();

    const toggle = await screen.findByRole('button', { name: /Search options/ });
    await waitFor(() => expect(toggle.getAttribute('aria-expanded')).toBe('false'));
    expect(await screen.findByText('0 km²')).toBeTruthy();
    expect(screen.getByText('0% of the town’s area')).toBeTruthy();
    expect(screen.getAllByText('30 min').length).toBeGreaterThan(0);
    expect(screen.queryByText('No stops within walking time of the address.')).toBeNull();
  });
});
