import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type * as api from './api';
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

describe('MapPage coverage options', () => {
  beforeEach(resetApiMocks);

  afterEach(() => localStorage.clear());

  it('recalculates with the changed options and honours the transfers checkbox', async () => {
    localStorage.setItem(ADDRESS_HISTORY_KEY, JSON.stringify([home]));
    renderPage();
    await setDateAndTime();

    fireEvent.click(screen.getByRole('button', { name: '60 min' }));
    fireEvent.click(screen.getByLabelText('Transfers'));

    await waitFor(() =>
      expect(calculateCoverage).toHaveBeenLastCalledWith(
        expect.objectContaining({ journeyLimit: 60, includeTransfers: false }),
        expect.any(AbortSignal),
      ),
    );
    expect(
      screen.getByRole('slider', { name: /Walking time/ }).closest('div')?.textContent,
    ).toContain('up to 360 m');
  });

  it('offers journey limit presets and sends the chosen one to the coverage API', async () => {
    localStorage.setItem(ADDRESS_HISTORY_KEY, JSON.stringify([home]));
    renderPage();
    await waitFor(() => expect(calculateCoverage).toHaveBeenCalledTimes(1));

    const group = screen.getByRole('group', { name: 'Maximum travel time' });
    const presets = within(group).getAllByRole('button');
    expect(presets.map((button) => button.textContent)).toEqual([
      '20 min',
      '30 min',
      '60 min',
      '90 min',
    ]);
    expect(screen.getByRole('button', { name: '30 min' })).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByRole('button', { name: '90 min' }));
    await waitFor(() => expect(calculateCoverage).toHaveBeenCalledTimes(2));
    expect(calculateCoverage).toHaveBeenLastCalledWith(
      expect.objectContaining({ journeyLimit: 90 }),
      expect.any(AbortSignal),
    );
    expect(screen.getByRole('button', { name: '90 min' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('switches route lines between auto, show and hide without a new search', async () => {
    localStorage.setItem(ADDRESS_HISTORY_KEY, JSON.stringify([home]));
    renderPage();
    await waitFor(() => expect(calculateCoverage).toHaveBeenCalledTimes(1));

    const group = screen.getByRole('group', { name: 'Route lines' });
    expect(within(group).getByRole('button', { name: 'Auto' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    fireEvent.click(within(group).getByRole('button', { name: 'Hide' }));
    expect(within(group).getByRole('button', { name: 'Hide' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(calculateCoverage).toHaveBeenCalledTimes(1);
  });

  it('uses 5-minute walking steps', async () => {
    renderPage();
    await screen.findByLabelText('Date');
    const walk = screen.getByRole('slider', { name: /Walking time/ });
    expect(walk.getAttribute('step')).toBe('5');
    expect(walk.getAttribute('min')).toBe('5');
  });

  it('shows help behind a click-triggered control', async () => {
    renderPage();
    await screen.findByLabelText('Date');
    const [help] = screen.getAllByRole('button', { name: 'Show help' });
    expect(help).toHaveAttribute('aria-expanded', 'false');
    const panel = document.getElementById(help!.getAttribute('popovertarget')!)!;
    const toggle = new Event('toggle');
    Object.defineProperty(toggle, 'newState', { value: 'open' });
    fireEvent(panel, toggle);
    expect(help).toHaveAttribute('aria-expanded', 'true');
  });

  it('reuses fresh coverage for an exact request after changing and restoring an option', async () => {
    localStorage.setItem(ADDRESS_HISTORY_KEY, JSON.stringify([home]));
    renderPage();
    await waitFor(() => expect(calculateCoverage).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole('button', { name: '60 min' }));
    await waitFor(() => expect(calculateCoverage).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByRole('button', { name: '60 min' })).toBeEnabled());

    fireEvent.click(screen.getByRole('button', { name: '30 min' }));
    await waitFor(() => expect(screen.getByRole('button', { name: '60 min' })).toBeEnabled());
    expect(calculateCoverage).toHaveBeenCalledTimes(2);
  });

  it('derives a lower journey limit from fresh coverage with the same other options', async () => {
    localStorage.setItem(ADDRESS_HISTORY_KEY, JSON.stringify([home]));
    renderPage();
    await waitFor(() => expect(calculateCoverage).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole('button', { name: '90 min' }));
    await waitFor(() => expect(calculateCoverage).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByRole('button', { name: '90 min' })).toBeEnabled());

    fireEvent.click(screen.getByRole('button', { name: '20 min' }));
    await waitFor(() => expect(screen.getByRole('button', { name: '90 min' })).toBeEnabled());
    expect(calculateCoverage).toHaveBeenCalledTimes(2);
  });

  it('does not present the previous coverage as current while new options debounce', async () => {
    localStorage.setItem(ADDRESS_HISTORY_KEY, JSON.stringify([home]));
    calculateCoverage.mockResolvedValue(coverageResponse({ status: 'no_origin_stops' }));
    renderPage();
    await waitFor(() => expect(calculateCoverage).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('No stops within walking time of the address.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '60 min' }));
    expect(screen.queryByText('No stops within walking time of the address.')).toBeNull();
    expect(screen.getByRole('status', { name: 'Searching connections' })).toBeTruthy();
  });

  it('debounces rapid option changes into one request for the latest values', async () => {
    localStorage.setItem(ADDRESS_HISTORY_KEY, JSON.stringify([home]));
    renderPage();
    await waitFor(() => expect(calculateCoverage).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole('button', { name: '60 min' }));
    fireEvent.click(screen.getByRole('button', { name: '90 min' }));

    await waitFor(() => expect(calculateCoverage).toHaveBeenCalledTimes(2));
    expect(calculateCoverage).toHaveBeenLastCalledWith(
      expect.objectContaining({ journeyLimit: 90 }),
      expect.any(AbortSignal),
    );
  });

  it('applies a walking slider drag only on pointer release', async () => {
    localStorage.setItem(ADDRESS_HISTORY_KEY, JSON.stringify([home]));
    renderPage();
    await setDateAndTime();
    await waitFor(() => expect(calculateCoverage).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(screen.queryByRole('status', { name: 'Searching connections' })).toBeNull(),
    );
    const walk = screen.getByRole('slider', { name: /Walking time/ });

    fireEvent.pointerDown(walk);
    fireEvent.change(walk, { target: { value: '10' } });
    fireEvent.change(walk, { target: { value: '15' } });
    await new Promise((done) => setTimeout(done, 400));
    expect(calculateCoverage).toHaveBeenCalledTimes(1);

    fireEvent.pointerUp(walk);
    await waitFor(() => expect(calculateCoverage).toHaveBeenCalledTimes(2));
    expect(calculateCoverage.mock.calls[1][0]).toMatchObject({ walkMinutes: 15 });
  });

  it('hides the minimum transfer slider without transfers', async () => {
    renderPage();
    await screen.findByLabelText('Date');
    const slider = screen.getByRole('slider', { name: 'Transfer time' });
    expect(slider.closest('[inert]')).toBeNull();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Transfers' }));
    expect(slider.closest('[inert]')).not.toBeNull();
  });
});
