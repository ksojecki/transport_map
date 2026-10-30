import { fireEvent, screen, waitFor } from '@testing-library/react';
import * as api from '../api';
import type { CoverageResponse } from '@ksojecki/transport-heat-map-shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ADDRESS_HISTORY_KEY } from '../utils/addressHistory';
import {
  home,
  coverageResponse,
  renderPage,
  setDateAndTime,
  calculateCoverage,
  resetApiMocks,
} from './map-page-fixtures.test-utils';

vi.mock('../components/CoverageMap', () => ({
  CoverageMap: () => <div data-testid="map" />,
}));
vi.mock('../api', async (importOriginal) => ({
  ...(await importOriginal<typeof api>()),
  calculateCoverage: vi.fn<typeof api.calculateCoverage>(),
  getAvailability: vi.fn<typeof api.getAvailability>(),
  searchAddresses: vi.fn<typeof api.searchAddresses>(),
  suggestAddresses: vi.fn<typeof api.suggestAddresses>(),
}));

describe('MapPage status and errors', () => {
  beforeEach(resetApiMocks);

  afterEach(() => localStorage.clear());

  it('shows a spinner on the map and locks all form controls during an automatic search', async () => {
    localStorage.setItem(ADDRESS_HISTORY_KEY, JSON.stringify([home]));
    let resolveFirst: ((value: CoverageResponse) => void) | undefined;
    calculateCoverage.mockImplementationOnce(
      () => new Promise<CoverageResponse>((resolve) => (resolveFirst = resolve)),
    );
    renderPage();
    await setDateAndTime();

    await waitFor(() => expect(calculateCoverage).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('status', { name: 'Searching connections' })).toBeTruthy();
    expect(screen.getByRole('slider', { name: /Maximum travel time/ })).toBeEnabled();
    expect(screen.getByRole('combobox')).toBeDisabled();
    expect(screen.getByLabelText('Date')).toBeDisabled();
    expect(screen.getByLabelText('Time')).toBeDisabled();
    resolveFirst?.(coverageResponse({ status: 'no_origin_stops' }));
    await waitFor(() =>
      expect(screen.queryByRole('status', { name: 'Searching connections' })).toBeNull(),
    );
    expect(screen.getByRole('slider', { name: /Maximum travel time/ })).not.toBeDisabled();
    expect(screen.getByText('No stops within walking time of the address.')).toBeTruthy();
  });

  it('warns about feeds outside their coverage and reports server errors', async () => {
    localStorage.setItem(ADDRESS_HISTORY_KEY, JSON.stringify([home]));
    calculateCoverage.mockResolvedValueOnce(
      coverageResponse({
        coverage: {
          start: '2029-12-01',
          end: '2030-03-01',
          providers: [
            {
              provider: 'ZTM Gdańsk',
              start: '2029-12-01',
              end: '2030-03-01',
              status: 'covered',
            },
            {
              provider: 'ZKM Gdynia',
              start: '2030-02-01',
              end: '2030-02-28',
              status: 'outside_coverage',
            },
          ],
        },
      }),
    );
    renderPage();

    await waitFor(() =>
      expect(screen.getByText(/No timetable data for ZKM Gdynia on the selected day/)).toBeTruthy(),
    );
    expect(screen.queryByText(/No timetable data for ZTM Gdańsk/)).toBeNull();

    calculateCoverage.mockRejectedValueOnce(new api.ApiError(500, 'boom'));
    fireEvent.change(screen.getByRole('slider', { name: /Maximum travel time/ }), {
      target: { value: '40' },
    });
    await waitFor(() =>
      expect(screen.getByText('Could not calculate connections: boom')).toBeTruthy(),
    );
  });

  it('renders Polish copy for the Polish language', async () => {
    renderPage('pl');

    expect(screen.getByRole('combobox', { name: 'Adres w Trójmieście i okolicach' })).toBeTruthy();
    await screen.findByText('Zapas na przesiadkę');
    expect(screen.queryByRole('button', { name: 'Ustaw adres' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Oblicz połączenia' })).toBeNull();
    expect(screen.getByText('Zapas na przesiadkę')).toBeTruthy();
    expect(screen.queryByText('Rano')).toBeNull();
    expect(screen.queryByText('Wyniki', { exact: true })).toBeNull();
    expect(screen.queryByRole('link', { name: /rozkładzie jazdy/ })).toBeNull();
  });
});
