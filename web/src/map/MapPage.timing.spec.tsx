import { fireEvent, screen, waitFor } from '@testing-library/react';
import type * as api from './api';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ADDRESS_HISTORY_KEY } from './hooks/addressHistory';
import {
  calculateCoverage,
  coverageResponse,
  getAvailability,
  home,
  renderPage,
  resetApiMocks,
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

describe('MapPage timing mode', () => {
  beforeEach(resetApiMocks);

  afterEach(() => localStorage.clear());

  it('hides the timing-mode selector when observed timing is unavailable', async () => {
    getAvailability.mockResolvedValue({
      start: '2029-12-01',
      end: '2030-03-01',
      observedTimingAvailable: false,
    });
    localStorage.setItem(ADDRESS_HISTORY_KEY, JSON.stringify([home]));
    renderPage();

    await screen.findByLabelText('Time');
    expect(screen.queryByRole('group', { name: 'Travel times' })).not.toBeInTheDocument();
    await waitFor(() =>
      expect(calculateCoverage).toHaveBeenCalledWith(
        expect.objectContaining({ timingMode: 'scheduled' }),
        expect.anything(),
      ),
    );
  });

  it('shows the timing-mode selector when available, sends the chosen mode, and notes scheduled fallback providers', async () => {
    getAvailability.mockResolvedValue({
      start: '2029-12-01',
      end: '2030-03-01',
      observedTimingAvailable: true,
    });
    calculateCoverage.mockResolvedValue(
      coverageResponse({
        timing: {
          mode: 'typical',
          available: true,
          providers: [
            { provider: 'gdansk', mode: 'observed' },
            { provider: 'gdynia', mode: 'observed' },
            { provider: 'skm', mode: 'scheduled' },
            { provider: 'polregio', mode: 'scheduled' },
          ],
        },
      }),
    );
    localStorage.setItem(ADDRESS_HISTORY_KEY, JSON.stringify([home]));
    renderPage();

    const typicalButton = await screen.findByRole('button', { name: 'Typical' });
    expect(screen.getByRole('button', { name: 'Scheduled' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    fireEvent.click(typicalButton);
    await waitFor(() =>
      expect(calculateCoverage).toHaveBeenCalledWith(
        expect.objectContaining({ timingMode: 'typical' }),
        expect.anything(),
      ),
    );

    expect(
      await screen.findByText('SKM, POLREGIO: scheduled timetable (no delay data).'),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Pessimistic' }));
    await waitFor(() =>
      expect(calculateCoverage).toHaveBeenCalledWith(
        expect.objectContaining({ timingMode: 'pessimistic' }),
        expect.anything(),
      ),
    );
  });
});
