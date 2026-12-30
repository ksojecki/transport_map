import { fireEvent, render, screen, within, type RenderResult } from '@testing-library/react';
import { createInstance } from 'i18next';
import { I18nextProvider, initReactI18next } from 'react-i18next';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { PurposeUIProvider } from '@ksojecki/purpose-ui/provider';
import { reactRouter } from '@ksojecki/purpose-ui/react-router';
import { tablerIcons } from '@ksojecki/purpose-ui/tabler-icons';
import type { CoverageResponse } from '@ksojecki/transport-heat-map-shared';
import { vi } from 'vitest';
import * as api from './api';
import { MAP_NS, mapResources } from './i18n';
import { MapPage } from './MapPage';

export const calculateCoverage = vi.mocked(api.calculateCoverage);
export const getAvailability = vi.mocked(api.getAvailability);
export const searchAddresses = vi.mocked(api.searchAddresses);
export const suggestAddresses = vi.mocked(api.suggestAddresses);
export const getAccessBenchmark = vi.mocked(api.getAccessBenchmark);

export const home = {
  address: 'Jana z Kolna 1, Gdańsk',
  latitude: 54.37,
  longitude: 18.6,
};
export const work = {
  address: 'Świętojańska 10, Gdynia',
  latitude: 54.52,
  longitude: 18.54,
};

export function coverageResponse(overrides: Partial<CoverageResponse> = {}): CoverageResponse {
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

export function renderPage(language = 'en'): RenderResult {
  const i18n = createInstance();
  void i18n.use(initReactI18next).init({
    lng: language,
    resources: mapResources,
    defaultNS: MAP_NS,
    interpolation: { escapeValue: false },
  });

  return render(
    <PurposeUIProvider icons={tablerIcons} router={reactRouter}>
      <QueryClientProvider client={new QueryClient()}>
        <I18nextProvider i18n={i18n}>
          <MemoryRouter>
            <MapPage />
          </MemoryRouter>
        </I18nextProvider>
      </QueryClientProvider>
    </PurposeUIProvider>,
  );
}

export function setDate(date: string) {
  const trigger = screen.getByLabelText('Date');
  const popoverId = trigger.getAttribute('aria-controls');
  const panel = popoverId ? document.getElementById(popoverId) : null;
  if (!panel?.querySelector('[data-date]')) {
    fireEvent.click(trigger);
  }
  const calendarRoot = panel ?? document;
  const targetMonth = date.slice(0, 7);
  for (let step = 0; step < 60; step += 1) {
    const dayButton = calendarRoot.querySelector<HTMLButtonElement>(`[data-date="${date}"]`);
    if (dayButton) {
      fireEvent.click(dayButton);
      return;
    }
    const visibleDates = Array.from(
      calendarRoot.querySelectorAll<HTMLButtonElement>('[data-date]'),
      (button) => button.getAttribute('data-date') ?? '',
    );
    const shownMonth = visibleDates[Math.floor(visibleDates.length / 2)]?.slice(0, 7);
    if (!shownMonth) {
      throw new Error('Calendar did not open');
    }
    const buttonLabel = shownMonth < targetMonth ? 'Next month' : 'Previous month';
    fireEvent.click(screen.getByRole('button', { name: buttonLabel }));
  }
  throw new Error(`Date ${date} not found in calendar`);
}

export async function setDateAndTime(date = '2030-01-02', time = '08:30') {
  await screen.findByLabelText('Date');
  setDate(date);
  const [hour, minute] = time.split(':');
  fireEvent.click(screen.getByLabelText('Time'));
  fireEvent.click(
    within(screen.getByRole('group', { name: 'Select hour' })).getByRole('button', { name: hour }),
  );
  fireEvent.click(
    within(screen.getByRole('group', { name: 'Select minute' })).getByRole('button', {
      name: minute,
    }),
  );
}

/** Resets the API mocks and the saved addresses before each MapPage scenario. */
export function resetApiMocks() {
  localStorage.clear();
  getAvailability.mockReset().mockResolvedValue({
    start: '2029-12-01',
    end: '2030-03-01',
    observedTimingAvailable: false,
  });
  calculateCoverage.mockReset().mockResolvedValue(coverageResponse());
  searchAddresses.mockReset().mockResolvedValue([home]);
  suggestAddresses.mockReset().mockResolvedValue([]);
  getAccessBenchmark.mockReset().mockResolvedValue(null);
}
