// oxlint-disable max-lines -- Page-flow scenarios share one rendered app fixture.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createInstance } from 'i18next';
import { I18nextProvider, initReactI18next } from 'react-i18next';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { CoverageResponse } from '@ksojecki/transport-heat-map-shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as api from '../api';
import { ROUTING_NS, routingResources } from '../i18n';
import { ADDRESS_HISTORY_KEY, LEGACY_ADDRESS_KEY } from '../utils/addressHistory';
import { MapPage } from './MapPage';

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

const calculateCoverage = vi.mocked(api.calculateCoverage);
const getAvailability = vi.mocked(api.getAvailability);
const searchAddresses = vi.mocked(api.searchAddresses);
const suggestAddresses = vi.mocked(api.suggestAddresses);

const home = {
  address: 'Jana z Kolna 1, Gdańsk',
  latitude: 54.37,
  longitude: 18.6,
};
const work = {
  address: 'Świętojańska 10, Gdynia',
  latitude: 54.52,
  longitude: 18.54,
};

function coverageResponse(overrides: Partial<CoverageResponse> = {}): CoverageResponse {
  return {
    status: 'ok',
    date: '2030-01-02',
    time: '08:30',
    coverage: { start: '2029-12-01', end: '2030-03-01', providers: [] },
    counts: { direct: 1234, transfers: 56, origins: 7 },
    originWalk: { center: home, radiusMeters: 360 },
    originStops: [],
    destinations: [],
    contourSources: [],
    contours: [],
    ...overrides,
  };
}

function renderPage(language = 'en') {
  const i18n = createInstance();
  void i18n.use(initReactI18next).init({
    lng: language,
    resources: routingResources,
    defaultNS: ROUTING_NS,
    interpolation: { escapeValue: false },
  });

  return render(
    <QueryClientProvider client={new QueryClient()}>
      <I18nextProvider i18n={i18n}>
        <MapPage />
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

function setDate(date: string) {
  if (!document.querySelector('calendar-date')) {
    fireEvent.click(screen.getByLabelText('Date'));
  }
  const calendar = document.querySelector('calendar-date');
  if (!calendar) {
    throw new Error('Calendar did not open');
  }
  (calendar as HTMLElement & { value: string }).value = date;
  fireEvent(calendar, new Event('change', { bubbles: true }));
}

async function setDateAndTime(date = '2030-01-02', time = '08:30') {
  await screen.findByLabelText('Date');
  setDate(date);
  const [hour, minute] = time.split(':');
  fireEvent.click(screen.getByLabelText('Time'));
  fireEvent.click(screen.getByRole('button', { name: hour }));
  fireEvent.click(screen.getByRole('button', { name: minute }));
}

describe('MapPage', () => {
  beforeEach(() => {
    localStorage.clear();
    getAvailability.mockReset().mockResolvedValue({
      start: '2029-12-01',
      end: '2030-03-01',
    });
    calculateCoverage.mockReset().mockResolvedValue(coverageResponse());
    searchAddresses.mockReset().mockResolvedValue([home]);
    suggestAddresses.mockReset().mockResolvedValue([]);
  });

  afterEach(() => localStorage.clear());

  it('sets an address through the search fallback and requests coverage with the form values', async () => {
    const user = userEvent.setup();
    renderPage();
    await setDateAndTime();

    await user.type(screen.getByLabelText('Address in Tricity and surroundings'), 'Jana z Kolna 1');
    await user.keyboard('{Enter}');

    expect(searchAddresses).toHaveBeenCalledWith('Jana z Kolna 1', expect.any(AbortSignal));
    expect(JSON.parse(localStorage.getItem(ADDRESS_HISTORY_KEY) ?? '[]')).toEqual([home]);

    await waitFor(() => expect(calculateCoverage).toHaveBeenCalled());
    expect(calculateCoverage).toHaveBeenLastCalledWith(
      {
        latitude: home.latitude,
        longitude: home.longitude,
        date: '2030-01-02',
        time: '08:30',
        journeyLimit: 20,
        walkMinutes: 5,
        minimumTransfer: 2,
        includeTransfers: true,
        includeRail: true,
      },
      expect.any(AbortSignal),
    );
  }, 10_000);

  it('shows debounced suggestions and sets a suggested address without a search request', async () => {
    suggestAddresses.mockResolvedValue([home]);
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByLabelText('Address in Tricity and surroundings'), 'Jana');
    await waitFor(() => expect(suggestAddresses).toHaveBeenCalledTimes(1), { timeout: 3_000 });
    expect(suggestAddresses).toHaveBeenCalledWith('Jana', expect.any(AbortSignal));
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(1), {
      timeout: 3_000,
    });

    await user.clear(screen.getByLabelText('Address in Tricity and surroundings'));
    await user.type(screen.getByLabelText('Address in Tricity and surroundings'), 'Jana');
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(1));
    expect(suggestAddresses).toHaveBeenCalledTimes(1);

    await user.clear(screen.getByLabelText('Address in Tricity and surroundings'));
    await user.type(screen.getByLabelText('Address in Tricity and surroundings'), home.address);
    await waitFor(() => expect(suggestAddresses).toHaveBeenCalledTimes(2), { timeout: 3_000 });
    await user.click(await screen.findByRole('option', { name: home.address }, { timeout: 3_000 }));

    expect(searchAddresses).not.toHaveBeenCalled();
  }, 15_000);

  it('shows the not-found message when the search returns nothing', async () => {
    searchAddresses.mockResolvedValue([]);
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByLabelText('Address in Tricity and surroundings'), 'Nowhere');
    await user.keyboard('{Enter}');

    await waitFor(() => expect(screen.getByText(/was not found in Tricity/)).toBeTruthy());
    expect(calculateCoverage).not.toHaveBeenCalled();
  });

  it('restores the latest saved address, migrates the legacy key and switches between saved addresses', async () => {
    const user = userEvent.setup();
    localStorage.setItem(ADDRESS_HISTORY_KEY, JSON.stringify([home]));
    localStorage.setItem(LEGACY_ADDRESS_KEY, JSON.stringify(work));
    renderPage();
    await setDateAndTime();

    expect(localStorage.getItem(LEGACY_ADDRESS_KEY)).toBeNull();
    expect(JSON.parse(localStorage.getItem(ADDRESS_HISTORY_KEY) ?? '[]')).toEqual([work, home]);

    await user.click(screen.getByRole('combobox'));
    const list = await screen.findByRole('listbox');
    expect(within(list).getAllByRole('option')).toHaveLength(2);

    await user.click(within(list).getByRole('option', { name: new RegExp(home.address) }));
    await waitFor(() =>
      expect(calculateCoverage).toHaveBeenLastCalledWith(
        expect.objectContaining({
          latitude: home.latitude,
          longitude: home.longitude,
        }),
        expect.any(AbortSignal),
      ),
    );
  });

  it('recalculates with the changed options and honours the transfers checkbox', async () => {
    localStorage.setItem(ADDRESS_HISTORY_KEY, JSON.stringify([home]));
    renderPage();
    await setDateAndTime();

    fireEvent.change(screen.getByRole('slider', { name: /Maximum travel time/ }), {
      target: { value: '45' },
    });
    fireEvent.click(screen.getByLabelText('Include transfers'));

    await waitFor(() =>
      expect(calculateCoverage).toHaveBeenLastCalledWith(
        expect.objectContaining({ journeyLimit: 45, includeTransfers: false }),
        expect.any(AbortSignal),
      ),
    );
    expect(
      screen.getByRole('slider', { name: /Walking time/ }).closest('div')?.textContent,
    ).toContain('5 min · up to 360 m');
  });

  it('uses 10-minute journey steps and keeps the walking step', async () => {
    renderPage();
    await screen.findByLabelText('Date');
    expect(screen.getByRole('slider', { name: /Maximum travel time/ }).getAttribute('step')).toBe(
      '10',
    );
    expect(screen.getByRole('slider', { name: /Walking time/ }).getAttribute('step')).toBe('1');
  });

  it('shows help behind a click-triggered control', async () => {
    renderPage();
    await screen.findByLabelText('Date');
    const [help] = screen.getAllByLabelText('Show help');
    expect(help?.closest('details')?.hasAttribute('open')).toBe(false);
    fireEvent.click(help!);
    expect(help?.closest('details')?.hasAttribute('open')).toBe(true);
  });

  it('waits for an address and offers automatic search without a calculate button', async () => {
    renderPage();
    await screen.findByLabelText('Date');
    expect(screen.queryByRole('button', { name: 'Calculate connections' })).toBeNull();
    expect(calculateCoverage).not.toHaveBeenCalled();
  });

  it('limits exact date and time controls to server availability', async () => {
    localStorage.setItem(ADDRESS_HISTORY_KEY, JSON.stringify([home]));
    renderPage();
    await screen.findByLabelText('Time');
    expect(screen.getByLabelText('Time')).toHaveTextContent(/^\d{2}:\d{2}$/);
    fireEvent.click(screen.getByLabelText('Time'));
    expect(screen.getByRole('button', { name: '23' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '08' }));
    expect(screen.getByRole('group', { name: 'Select minute' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '30' }));
    fireEvent.click(screen.getByLabelText('Date'));
    const calendar = document.querySelector('calendar-date');
    expect(calendar?.getAttribute('min')).toBe('2029-12-01');
    expect(calendar?.getAttribute('max')).toBe('2030-03-01');
    setDate('2030-03-01');
    fireEvent.click(screen.getByLabelText('Time'));
    expect(screen.queryByRole('button', { name: '23' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '22' }));
    expect(screen.queryByRole('button', { name: '35' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '30' }));
    expect(screen.getByLabelText('Time')).toHaveTextContent('22:30');
  });

  it('waits for a minute choice before recalculating a drafted hour', async () => {
    localStorage.setItem(ADDRESS_HISTORY_KEY, JSON.stringify([home]));
    renderPage();
    await waitFor(() => expect(calculateCoverage).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByLabelText('Time'));
    fireEvent.click(screen.getByRole('button', { name: '08' }));
    expect(calculateCoverage).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: '35' }));
    await waitFor(() => expect(calculateCoverage).toHaveBeenCalledTimes(2));
    expect(calculateCoverage).toHaveBeenLastCalledWith(
      expect.objectContaining({ time: '08:35' }),
      expect.any(AbortSignal),
    );
  });

  it('reuses fresh coverage for an exact request after changing and restoring an option', async () => {
    localStorage.setItem(ADDRESS_HISTORY_KEY, JSON.stringify([home]));
    renderPage();
    await waitFor(() => expect(calculateCoverage).toHaveBeenCalledTimes(1));

    const limit = screen.getByRole('slider', { name: /Maximum travel time/ });
    fireEvent.change(limit, { target: { value: '30' } });
    await waitFor(() => expect(calculateCoverage).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(screen.getByRole('slider', { name: /Maximum travel time/ })).toBeEnabled(),
    );

    fireEvent.change(screen.getByRole('slider', { name: /Maximum travel time/ }), {
      target: { value: '20' },
    });
    await waitFor(() =>
      expect(screen.getByRole('slider', { name: /Maximum travel time/ })).toBeEnabled(),
    );
    expect(calculateCoverage).toHaveBeenCalledTimes(2);
  });

  it('derives a lower journey limit from fresh coverage with the same other options', async () => {
    localStorage.setItem(ADDRESS_HISTORY_KEY, JSON.stringify([home]));
    renderPage();
    await waitFor(() => expect(calculateCoverage).toHaveBeenCalledTimes(1));

    fireEvent.change(screen.getByRole('slider', { name: /Maximum travel time/ }), {
      target: { value: '40' },
    });
    await waitFor(() => expect(calculateCoverage).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(screen.getByRole('slider', { name: /Maximum travel time/ })).toBeEnabled(),
    );

    fireEvent.change(screen.getByRole('slider', { name: /Maximum travel time/ }), {
      target: { value: '10' },
    });
    await waitFor(() =>
      expect(screen.getByRole('slider', { name: /Maximum travel time/ })).toBeEnabled(),
    );
    expect(calculateCoverage).toHaveBeenCalledTimes(2);
  });

  it('does not present the previous coverage as current while new options debounce', async () => {
    localStorage.setItem(ADDRESS_HISTORY_KEY, JSON.stringify([home]));
    calculateCoverage.mockResolvedValue(coverageResponse({ status: 'no_origin_stops' }));
    renderPage();
    await waitFor(() => expect(calculateCoverage).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('No stops within walking time of the address.')).toBeTruthy();

    fireEvent.change(screen.getByRole('slider', { name: /Maximum travel time/ }), {
      target: { value: '30' },
    });
    expect(screen.queryByText('No stops within walking time of the address.')).toBeNull();
    expect(screen.getByRole('status', { name: 'Searching connections' })).toBeTruthy();
  });

  it('debounces rapid option changes into one request for the latest values', async () => {
    localStorage.setItem(ADDRESS_HISTORY_KEY, JSON.stringify([home]));
    renderPage();
    await waitFor(() => expect(calculateCoverage).toHaveBeenCalledTimes(1));

    const limit = screen.getByRole('slider', { name: /Maximum travel time/ });
    fireEvent.change(limit, { target: { value: '30' } });
    fireEvent.change(limit, { target: { value: '40' } });

    await waitFor(() => expect(calculateCoverage).toHaveBeenCalledTimes(2));
    expect(calculateCoverage).toHaveBeenLastCalledWith(
      expect.objectContaining({ journeyLimit: 40 }),
      expect.any(AbortSignal),
    );
  });

  it('includes rail by default and lets the user turn it off', async () => {
    const user = userEvent.setup();
    renderPage();
    const rail = await screen.findByRole('checkbox', { name: 'Include rail' });
    expect(rail).toBeChecked();
    await user.click(rail);
    await waitFor(() =>
      expect(getAvailability).toHaveBeenLastCalledWith(false, expect.any(AbortSignal)),
    );
    expect(screen.queryByText('Yellow line: rail')).toBeNull();
  });

  it('does not use rail availability while non-rail availability is still loading', async () => {
    const user = userEvent.setup();
    let resolveAvailability: ((value: { start: string; end: string }) => void) | undefined;
    getAvailability
      .mockResolvedValueOnce({ start: '2029-12-01', end: '2030-03-01' })
      .mockImplementationOnce(() => new Promise((resolve) => (resolveAvailability = resolve)));
    renderPage();
    const rail = await screen.findByRole('checkbox', { name: 'Include rail' });
    await user.click(rail);

    expect(getAvailability).toHaveBeenLastCalledWith(false, expect.any(AbortSignal));
    expect(screen.queryByLabelText('Date')).toBeNull();
    expect(calculateCoverage).not.toHaveBeenCalled();

    resolveAvailability?.({ start: '2030-01-01', end: '2030-02-01' });
    await screen.findByLabelText('Date');
  });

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

  it('applies a slider drag only on pointer release', async () => {
    localStorage.setItem(ADDRESS_HISTORY_KEY, JSON.stringify([home]));
    renderPage();
    await setDateAndTime();
    await waitFor(() => expect(calculateCoverage).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(screen.queryByRole('status', { name: 'Searching connections' })).toBeNull(),
    );
    const limit = screen.getByRole('slider', { name: /Maximum travel time/ });

    fireEvent.pointerDown(limit);
    fireEvent.change(limit, { target: { value: '40' } });
    fireEvent.change(limit, { target: { value: '50' } });
    await new Promise((done) => setTimeout(done, 400));
    expect(calculateCoverage).toHaveBeenCalledTimes(1);

    fireEvent.pointerUp(limit);
    await waitFor(() => expect(calculateCoverage).toHaveBeenCalledTimes(2));
    expect(calculateCoverage.mock.calls[1][0]).toMatchObject({ journeyLimit: 50 });
  });

  it('disables the minimum transfer slider without transfers', async () => {
    renderPage();
    await screen.findByLabelText('Date');
    const slider = screen.getByRole('slider', { name: 'Transfer time' });
    expect(slider).toBeEnabled();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Include transfers' }));
    expect(slider).toBeDisabled();
  });

  it('clears a pending search when rail availability temporarily removes the mode', async () => {
    localStorage.setItem(ADDRESS_HISTORY_KEY, JSON.stringify([home]));
    let resolveFirst: ((value: CoverageResponse) => void) | undefined;
    let resolveAvailability: ((value: { start: string; end: string }) => void) | undefined;
    getAvailability.mockImplementation((includeRail) =>
      includeRail
        ? Promise.resolve({ start: '2029-12-01', end: '2030-03-01' })
        : new Promise((resolve) => (resolveAvailability = resolve)),
    );
    calculateCoverage.mockImplementationOnce(
      () => new Promise<CoverageResponse>((resolve) => (resolveFirst = resolve)),
    );
    renderPage();
    await setDateAndTime();
    await waitFor(() => expect(calculateCoverage).toHaveBeenCalledTimes(1));

    const rail = screen.getByRole('checkbox', { name: 'Include rail' });
    rail.closest('fieldset')!.removeAttribute('disabled');
    fireEvent.click(rail);

    await waitFor(() =>
      expect(screen.queryByRole('status', { name: 'Searching connections' })).toBeNull(),
    );
    expect(screen.queryByText('Set an address to find the starting stops.')).toBeNull();
    expect(screen.getByRole('combobox')).toBeEnabled();
    resolveAvailability?.({ start: '2029-12-15', end: '2030-02-15' });
    await screen.findByLabelText('Date');
    await waitFor(() => expect(calculateCoverage).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(screen.queryByRole('status', { name: 'Searching connections' })).toBeNull(),
    );
    expect(screen.getByRole('slider', { name: /Maximum travel time/ })).toBeEnabled();
    resolveFirst?.(coverageResponse());
  });

  it('closes an open date popup when a coverage request starts', async () => {
    localStorage.setItem(ADDRESS_HISTORY_KEY, JSON.stringify([home]));
    let resolve: ((value: CoverageResponse) => void) | undefined;
    calculateCoverage.mockImplementationOnce(
      () => new Promise<CoverageResponse>((done) => (resolve = done)),
    );
    renderPage();
    await setDateAndTime();
    await waitFor(() => expect(calculateCoverage).toHaveBeenCalledTimes(1));
    await act(async () => resolve?.(coverageResponse()));
    await waitFor(() =>
      expect(screen.queryByRole('status', { name: 'Searching connections' })).toBeNull(),
    );

    fireEvent.click(screen.getByLabelText('Date'));
    expect(document.querySelector('calendar-date')).toBeTruthy();
    let resolveSecond: ((value: CoverageResponse) => void) | undefined;
    calculateCoverage.mockImplementationOnce(
      () => new Promise<CoverageResponse>((done) => (resolveSecond = done)),
    );
    fireEvent.change(screen.getByRole('slider', { name: /Maximum travel time/ }), {
      target: { value: '40' },
    });
    await waitFor(() => expect(calculateCoverage).toHaveBeenCalledTimes(2));
    expect(screen.getByRole('slider', { name: /Maximum travel time/ })).toBeEnabled();
    await waitFor(() => expect(document.querySelector('calendar-date')).toBeNull());
    expect(screen.getByRole('combobox')).toBeDisabled();
    await act(async () => resolveSecond?.(coverageResponse()));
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
