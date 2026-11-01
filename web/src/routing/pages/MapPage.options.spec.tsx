import { fireEvent, screen, waitFor } from '@testing-library/react';
import type * as api from '../api';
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

describe('MapPage coverage options', () => {
  beforeEach(resetApiMocks);

  afterEach(() => localStorage.clear());

  it('recalculates with the changed options and honours the transfers checkbox', async () => {
    localStorage.setItem(ADDRESS_HISTORY_KEY, JSON.stringify([home]));
    renderPage();
    await setDateAndTime();

    fireEvent.change(screen.getByRole('slider', { name: /Maximum travel time/ }), {
      target: { value: '45' },
    });
    fireEvent.click(screen.getByLabelText('Transfers'));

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

  it('uses 10-minute journey steps and uses 5-minute walking steps', async () => {
    renderPage();
    await screen.findByLabelText('Date');
    expect(screen.getByRole('slider', { name: /Maximum travel time/ }).getAttribute('step')).toBe(
      '10',
    );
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

  it('hides the minimum transfer slider without transfers', async () => {
    renderPage();
    await screen.findByLabelText('Date');
    const slider = screen.getByRole('slider', { name: 'Transfer time' });
    expect(slider.closest('[inert]')).toBeNull();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Transfers' }));
    expect(slider.closest('[inert]')).not.toBeNull();
  });
});
