import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type * as api from './api';
import userEvent from '@testing-library/user-event';
import type { CoverageResponse } from '@ksojecki/transport-heat-map-shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ADDRESS_HISTORY_KEY } from './hooks/addressHistory';
import {
  home,
  coverageResponse,
  renderPage,
  setDate,
  setDateAndTime,
  calculateCoverage,
  getAvailability,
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

describe('MapPage date, time and rail', () => {
  beforeEach(resetApiMocks);

  afterEach(() => localStorage.clear());

  it('limits exact date and time controls to server availability', async () => {
    localStorage.setItem(ADDRESS_HISTORY_KEY, JSON.stringify([home]));
    renderPage();
    await screen.findByLabelText('Time');
    expect(screen.getByLabelText('Time')).toHaveTextContent(/^\d{2}:\d{2}$/);
    fireEvent.click(screen.getByLabelText('Time'));
    const hourGroup = screen.getByRole('group', { name: 'Select hour' });
    const minuteGroup = screen.getByRole('group', { name: 'Select minute' });
    expect(within(hourGroup).getByRole('button', { name: '23' })).toBeEnabled();
    fireEvent.click(within(hourGroup).getByRole('button', { name: '08' }));
    fireEvent.click(within(minuteGroup).getByRole('button', { name: '30' }));

    setDate('2030-03-01');
    fireEvent.click(screen.getByLabelText('Date'));
    expect(document.querySelector('[data-date="2030-03-01"]')).toBeEnabled();
    expect(document.querySelector('[data-date="2030-03-02"]')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next month' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Previous month' })).toBeEnabled();
    fireEvent.click(screen.getByLabelText('Date'));

    setDate('2029-12-01');
    fireEvent.click(screen.getByLabelText('Date'));
    expect(screen.getByRole('button', { name: 'Previous month' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next month' })).toBeEnabled();
    fireEvent.click(screen.getByLabelText('Date'));

    setDate('2030-03-01');

    fireEvent.click(screen.getByLabelText('Time'));
    expect(within(hourGroup).getByRole('button', { name: '23' })).toBeDisabled();
    fireEvent.click(within(hourGroup).getByRole('button', { name: '22' }));
    expect(within(minuteGroup).getByRole('button', { name: '35' })).toBeDisabled();
    fireEvent.click(within(minuteGroup).getByRole('button', { name: '30' }));
    expect(screen.getByLabelText('Time')).toHaveTextContent('22:30');
  });

  it('keeps the time picker enabled for minute selection and discards an unfinished hour on Escape', async () => {
    const user = userEvent.setup();
    localStorage.setItem(ADDRESS_HISTORY_KEY, JSON.stringify([home]));
    renderPage();
    await waitFor(() => expect(calculateCoverage).toHaveBeenCalledTimes(1));

    const timeTrigger = screen.getByLabelText('Time');
    const initialTime = timeTrigger.textContent;
    fireEvent.click(timeTrigger);

    fireEvent.click(
      within(screen.getByRole('group', { name: 'Select hour' })).getByRole('button', {
        name: '09',
      }),
    );
    await user.keyboard('{Escape}');
    expect(timeTrigger).toHaveTextContent(initialTime);
    expect(calculateCoverage).toHaveBeenCalledTimes(1);

    fireEvent.click(timeTrigger);
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Select hour' })).getByRole('button', {
        name: '08',
      }),
    );
    expect(timeTrigger).toBeEnabled();
    expect(calculateCoverage).toHaveBeenCalledTimes(1);

    fireEvent.click(
      within(screen.getByRole('group', { name: 'Select minute' })).getByRole('button', {
        name: '35',
      }),
    );
    await waitFor(() =>
      expect(calculateCoverage).toHaveBeenLastCalledWith(
        expect.objectContaining({ time: '08:35' }),
        expect.any(AbortSignal),
      ),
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
    let resolveAvailability:
      | ((value: { start: string; end: string; observedTimingAvailable: boolean }) => void)
      | undefined;
    getAvailability
      .mockResolvedValueOnce({
        start: '2029-12-01',
        end: '2030-03-01',
        observedTimingAvailable: false,
      })
      .mockImplementationOnce(() => new Promise((resolve) => (resolveAvailability = resolve)));
    renderPage();
    const rail = await screen.findByRole('checkbox', { name: 'Include rail' });
    await user.click(rail);

    expect(getAvailability).toHaveBeenLastCalledWith(false, expect.any(AbortSignal));
    expect(screen.queryByLabelText('Date')).toBeNull();
    expect(calculateCoverage).not.toHaveBeenCalled();

    resolveAvailability?.({
      start: '2030-01-01',
      end: '2030-02-01',
      observedTimingAvailable: false,
    });
    await screen.findByLabelText('Date');
  });

  it('clears a pending search when rail availability temporarily removes the mode', async () => {
    localStorage.setItem(ADDRESS_HISTORY_KEY, JSON.stringify([home]));
    let resolveFirst: ((value: CoverageResponse) => void) | undefined;
    let resolveAvailability:
      | ((value: { start: string; end: string; observedTimingAvailable: boolean }) => void)
      | undefined;
    getAvailability.mockImplementation((includeRail) =>
      includeRail
        ? Promise.resolve({
            start: '2029-12-01',
            end: '2030-03-01',
            observedTimingAvailable: false,
          })
        : new Promise((resolve) => (resolveAvailability = resolve)),
    );
    calculateCoverage.mockImplementationOnce(
      () => new Promise<CoverageResponse>((resolve) => (resolveFirst = resolve)),
    );
    renderPage();
    await setDateAndTime();
    await waitFor(() => expect(calculateCoverage).toHaveBeenCalledTimes(1));

    const rail = screen.getByRole('checkbox', { name: 'Include rail' });
    fireEvent.click(rail);

    await waitFor(() =>
      expect(screen.queryByRole('status', { name: 'Searching connections' })).toBeNull(),
    );
    expect(screen.queryByText('Set an address to find the starting stops.')).toBeNull();
    expect(screen.getByRole('combobox')).toBeEnabled();
    resolveAvailability?.({
      start: '2029-12-15',
      end: '2030-02-15',
      observedTimingAvailable: false,
    });
    await screen.findByLabelText('Date');
    await waitFor(() => expect(calculateCoverage).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(screen.queryByRole('status', { name: 'Searching connections' })).toBeNull(),
    );
    expect(screen.getByRole('button', { name: '60 min' })).toBeEnabled();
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
    const datePanel = document.querySelector('[data-date]')!.closest<HTMLElement>('[popover]')!;
    const toggle = new Event('toggle');
    Object.defineProperty(toggle, 'newState', { value: 'open' });
    fireEvent(datePanel, toggle);
    datePanel.hidePopover = vi.fn<() => void>();
    let resolveSecond: ((value: CoverageResponse) => void) | undefined;
    calculateCoverage.mockImplementationOnce(
      () => new Promise<CoverageResponse>((done) => (resolveSecond = done)),
    );
    fireEvent.click(screen.getByRole('button', { name: '60 min' }));
    await waitFor(() => expect(calculateCoverage).toHaveBeenCalledTimes(2));
    expect(screen.getByRole('button', { name: '60 min' })).toBeEnabled();
    await waitFor(() => expect(datePanel.hidePopover).toHaveBeenCalled());
    expect(screen.getByRole('combobox')).toBeDisabled();
    await act(async () => resolveSecond?.(coverageResponse()));
  });
});
