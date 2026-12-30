import { screen, waitFor, within } from '@testing-library/react';
import type * as api from './api';
import { ApiError } from './api';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ADDRESS_HISTORY_KEY, LEGACY_ADDRESS_KEY } from './hooks/addressHistory';
import {
  home,
  work,
  renderPage,
  setDateAndTime,
  calculateCoverage,
  searchAddresses,
  suggestAddresses,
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

describe('MapPage address entry', () => {
  beforeEach(resetApiMocks);

  afterEach(() => localStorage.clear());

  it('sets an address through the search fallback and requests coverage with the form values', async () => {
    const user = userEvent.setup();
    renderPage();
    await setDateAndTime();

    await user.type(screen.getByLabelText('Address'), 'Jana z Kolna 1');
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
        journeyLimit: 30,
        walkMinutes: 5,
        minimumTransfer: 2,
        includeTransfers: true,
        includeRail: true,
        timingMode: 'scheduled',
      },
      expect.any(AbortSignal),
    );
  }, 10_000);

  it('does not suggest below four characters and never searches while typing', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByLabelText('Address'), 'Jan');
    await new Promise((resolve) => setTimeout(resolve, 800));

    expect(suggestAddresses).not.toHaveBeenCalled();
    expect(searchAddresses).not.toHaveBeenCalled();
  });

  it('tells the user when the address service is rate limited', async () => {
    searchAddresses.mockRejectedValue(new ApiError(429, 'Address provider rate limit reached.'));
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByLabelText('Address'), 'Jana z Kolna 1');
    await user.keyboard('{Enter}');

    expect(await screen.findByText('Address provider rate limit reached.')).toBeTruthy();
  });

  it('shows debounced suggestions and sets a suggested address without a search request', async () => {
    suggestAddresses.mockResolvedValue([home]);
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByLabelText('Address'), 'Jana');
    await waitFor(() => expect(suggestAddresses).toHaveBeenCalledTimes(1), { timeout: 3_000 });
    expect(suggestAddresses).toHaveBeenCalledWith('Jana', expect.any(AbortSignal));
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(1), {
      timeout: 3_000,
    });

    await user.clear(screen.getByLabelText('Address'));
    await user.type(screen.getByLabelText('Address'), 'Jana');
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(1));
    expect(suggestAddresses).toHaveBeenCalledTimes(1);

    await user.clear(screen.getByLabelText('Address'));
    await user.type(screen.getByLabelText('Address'), home.address);
    await waitFor(() => expect(suggestAddresses).toHaveBeenCalledTimes(2), { timeout: 3_000 });
    await user.click(await screen.findByRole('option', { name: home.address }, { timeout: 3_000 }));

    expect(searchAddresses).not.toHaveBeenCalled();
  }, 15_000);

  it('shows the not-found message when the search returns nothing', async () => {
    searchAddresses.mockResolvedValue([]);
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByLabelText('Address'), 'Nowhere');
    await user.keyboard('{Enter}');

    await waitFor(() =>
      expect(screen.getByText(/was not found in the Pomeranian Voivodeship/)).toBeTruthy(),
    );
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

  it('waits for an address and offers automatic search without a calculate button', async () => {
    renderPage();
    await screen.findByLabelText('Date');
    expect(screen.queryByRole('button', { name: 'Calculate connections' })).toBeNull();
    expect(calculateCoverage).not.toHaveBeenCalled();
  });

  it('lists the settings flat, with only the date and time in a disclosure, and submits the address from the primary button', async () => {
    const user = userEvent.setup();
    renderPage();
    await setDateAndTime();

    const transfers = screen.getByLabelText('Transfers');
    expect(transfers.closest('details')).toBeNull();
    expect(screen.queryByText('Advanced')).toBeNull();

    await user.type(screen.getByLabelText('Address'), 'Jana z Kolna 1');
    await user.click(screen.getByRole('button', { name: 'Show what I can reach' }));

    expect(searchAddresses).toHaveBeenCalledWith('Jana z Kolna 1', expect.any(AbortSignal));
  });
});
