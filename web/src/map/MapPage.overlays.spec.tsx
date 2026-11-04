import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type * as api from './api';
import type { CoverageResponse } from '@ksojecki/transport-heat-map-shared';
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

// The summary reads each destination's walking circle, so the stop needs coordinates.
const stop = {
  stop: { id: 'stop', name: 'Stop', latitude: 54.37, longitude: 18.6 },
  circle: { radiusMeters: 300 },
  journey: { kind: 'direct' },
} as unknown as CoverageResponse['destinations'][number];

describe('MapPage map overlays', () => {
  beforeEach(resetApiMocks);

  afterEach(() => localStorage.clear());

  it('shows the empty state until an address is chosen, then the result summary in the sheet header', async () => {
    const user = userEvent.setup();
    calculateCoverage.mockResolvedValue(
      coverageResponse({ destinations: [stop, stop, stop] as CoverageResponse['destinations'] }),
    );
    renderPage();

    expect(screen.getByRole('heading', { name: 'What can you reach without a car?' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'How to read the map' }).getAttribute('href')).toBe(
      '/#jak-czytac',
    );
    expect(screen.queryByText(/ districts · 30 min/)).toBeNull();

    await setDateAndTime();
    await user.type(screen.getByLabelText('Address'), 'Jana z Kolna 1');
    await user.keyboard('{Enter}');

    await waitFor(() =>
      expect(
        screen.queryByRole('heading', { name: 'What can you reach without a car?' }),
      ).toBeNull(),
    );
    await screen.findByText('Area', {}, { timeout: 5000 });

    const toggle = screen.getByRole('button', { name: 'Show details' });
    expect(screen.queryByText('Reachable area')).toBeNull();
    await user.click(toggle);
    expect(screen.getByText('Reachable area')).toBeTruthy();
    expect(screen.getByText('Districts reached')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Hide details' }));
    expect(screen.queryByText('Reachable area')).toBeNull();
  }, 10_000);

  it('shows zero reachable stops as a result, not only a message', async () => {
    localStorage.setItem(ADDRESS_HISTORY_KEY, JSON.stringify([home]));
    calculateCoverage.mockResolvedValue(coverageResponse({ status: 'no_origin_stops' }));
    renderPage();
    await setDateAndTime();

    const summary = await screen.findByText('0 km²', {}, { timeout: 5000 });
    expect(summary).toBeTruthy();
    expect(screen.getByText(/^0\/\d+$/)).toBeTruthy();
  });
});
