import { fireEvent, screen, waitFor } from '@testing-library/react';
import * as api from './api';
import type { CoverageResponse } from '@ksojecki/transport-heat-map-shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ADDRESS_HISTORY_KEY } from './hooks/addressHistory';
import {
  home,
  coverageResponse,
  renderPage,
  setDateAndTime,
  calculateCoverage,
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

const wejherowo = { address: 'Wejherowo centre', latitude: 54.605, longitude: 18.235 };
const rumia = { address: 'Rumia centre', latitude: 54.571, longitude: 18.388 };
const slupsk = { address: 'Słupsk centre', latitude: 54.464, longitude: 17.029 };
const tczew = { address: 'Tczew centre', latitude: 54.092, longitude: 18.777 };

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
    expect(screen.getByRole('button', { name: '60 min' })).toBeEnabled();
    expect(screen.getByRole('combobox')).toBeDisabled();
    expect(screen.getByLabelText('Date')).toBeDisabled();
    expect(screen.getByLabelText('Time')).toBeDisabled();
    resolveFirst?.(coverageResponse({ status: 'no_origin_stops' }));
    await waitFor(() =>
      expect(screen.queryByRole('status', { name: 'Searching connections' })).toBeNull(),
    );
    expect(screen.getByRole('button', { name: '60 min' })).not.toBeDisabled();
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
              provider: 'gdansk',
              start: '2029-12-01',
              end: '2030-03-01',
              status: 'covered',
            },
            {
              provider: 'gdynia',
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
    expect(screen.queryByText(/gdynia/)).toBeNull();

    calculateCoverage.mockRejectedValueOnce(new api.ApiError(500, 'boom'));
    fireEvent.click(screen.getByRole('button', { name: '60 min' }));
    await waitFor(() =>
      expect(screen.getByText('Could not calculate connections: boom')).toBeTruthy(),
    );
  });

  it.each([
    { origin: wejherowo, warnsWejherowo: true, name: 'Wejherowo' },
    { origin: rumia, warnsWejherowo: true, name: 'Rumia' },
    { origin: home, warnsWejherowo: false, name: 'Gdańsk' },
    { origin: slupsk, warnsWejherowo: false, name: 'Słupsk' },
  ])(
    'warns about a local feed only near its town (start in $name)',
    async ({ origin, warnsWejherowo }) => {
      localStorage.setItem(ADDRESS_HISTORY_KEY, JSON.stringify([origin]));
      calculateCoverage.mockResolvedValueOnce(
        coverageResponse({
          coverage: {
            start: '2029-12-01',
            end: '2030-03-01',
            providers: [
              {
                provider: 'wejherowo',
                start: '2030-02-01',
                end: '2030-02-28',
                status: 'outside_coverage',
              },
              {
                provider: 'gdynia',
                start: '2030-02-01',
                end: '2030-02-28',
                status: 'outside_coverage',
              },
            ],
          },
        }),
      );
      renderPage();

      // The required source is the sync point: its toast shows with the same result.
      await waitFor(() =>
        expect(
          screen.getByText(/No timetable data for ZKM Gdynia on the selected day/),
        ).toBeTruthy(),
      );
      const wejherowoWarning = screen.queryByText(/No timetable data for MZK Wejherowo/);
      expect(Boolean(wejherowoWarning)).toBe(warnsWejherowo);
    },
  );

  it.each([
    { origin: tczew, warns: true, name: 'Tczew' },
    { origin: home, warns: false, name: 'Gdańsk' },
  ])(
    'warns about a dropped local feed only near its town (start in $name)',
    async ({ origin, warns }) => {
      localStorage.setItem(ADDRESS_HISTORY_KEY, JSON.stringify([origin]));
      // The import dropped the optional Tczew feed, so it has no provider entry.
      calculateCoverage.mockResolvedValueOnce(
        coverageResponse({
          coverage: {
            start: '2029-12-01',
            end: '2030-03-01',
            providers: [
              {
                provider: 'gdynia',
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
        expect(
          screen.getByText(/No timetable data for ZKM Gdynia on the selected day/),
        ).toBeTruthy(),
      );
      expect(Boolean(screen.queryByText(/No timetable data for Komunikacja Miejska Tczew/))).toBe(
        warns,
      );
    },
  );

  it('names an unavailable feed in the warning when no stops are in walking reach', async () => {
    localStorage.setItem(ADDRESS_HISTORY_KEY, JSON.stringify([wejherowo]));
    calculateCoverage.mockResolvedValueOnce(
      coverageResponse({
        status: 'no_origin_stops',
        coverage: {
          start: '2029-12-01',
          end: '2030-03-01',
          providers: [
            {
              provider: 'wejherowo',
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
      expect(
        screen.getByText(/No timetable data for MZK Wejherowo on the selected day/),
      ).toBeTruthy(),
    );
    expect(screen.getByText('No stops within walking time of the address.')).toBeTruthy();
    expect(screen.queryByText(/wejherowo/)).toBeNull();
  });

  it('renders Polish copy for the Polish language', async () => {
    renderPage('pl');

    expect(screen.getByRole('combobox', { name: 'Adres' })).toBeTruthy();
    await screen.findByText('Zapas na przesiadkę');
    expect(screen.queryByRole('button', { name: 'Ustaw adres' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Oblicz połączenia' })).toBeNull();
    expect(screen.getByText('Zapas na przesiadkę')).toBeTruthy();
    expect(screen.queryByText('Rano')).toBeNull();
    expect(screen.queryByText('Wyniki', { exact: true })).toBeNull();
    expect(screen.queryByRole('link', { name: /rozkładzie jazdy/ })).toBeNull();
  });
});
