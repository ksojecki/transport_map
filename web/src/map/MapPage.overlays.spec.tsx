import { screen, waitFor, within } from '@testing-library/react';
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
}));

// The summary reads the number of destinations and each journey kind.
const stop = {
  stop: {},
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
    expect(
      screen.getByRole('link', { name: 'Read the idea behind the map' }).getAttribute('href'),
    ).toBe('/idea');
    expect(screen.queryByText(/Reachable stops/)).toBeNull();

    await setDateAndTime();
    await user.type(screen.getByLabelText('Address'), 'Jana z Kolna 1');
    await user.keyboard('{Enter}');

    await waitFor(() =>
      expect(
        screen.queryByRole('heading', { name: 'What can you reach without a car?' }),
      ).toBeNull(),
    );
    const summary = await screen.findByText('Reachable stops · 30 min', {}, { timeout: 5000 });
    expect(within(summary.parentElement!).getByText('3')).toBeTruthy();

    const toggle = screen.getByRole('button', { name: 'Show details' });
    expect(screen.queryByText('Starting stops')).toBeNull();
    await user.click(toggle);
    expect(screen.getByText('Starting stops')).toBeTruthy();
    expect(screen.getByText('With a transfer')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Hide details' }));
    expect(screen.queryByText('Starting stops')).toBeNull();
  }, 10_000);

  it('shows zero reachable stops as a result, not only a message', async () => {
    localStorage.setItem(ADDRESS_HISTORY_KEY, JSON.stringify([home]));
    calculateCoverage.mockResolvedValue(coverageResponse({ status: 'no_origin_stops' }));
    renderPage();
    await setDateAndTime();

    const summary = await screen.findByText('Reachable stops · 30 min', {}, { timeout: 5000 });
    expect(within(summary.parentElement!).getByText('0')).toBeTruthy();
  });
});
