import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createInstance } from 'i18next';
import { I18nextProvider, initReactI18next } from 'react-i18next';
import type { AccessBenchmarkResponse } from '@ksojecki/transport-heat-map-shared';
import { describe, expect, it } from 'vitest';
import { summarizeAccess } from '../accessSummary';
import { mapResources, MAP_NS } from '../i18n';
import { defaultTravelOptions, type TravelOptions } from '../hooks/useTravelOptions';
import { coverageResponse, home } from '../map-page-fixtures.test-utils';
import { ResultSummaryOverlay, type ReadyCoverage } from './ResultSummary';

// 2030-01-02 is a Wednesday, 2030-01-05 a Saturday, 2030-01-06 a Sunday.
const options: TravelOptions = {
  ...defaultTravelOptions(),
  date: '2030-01-02',
  time: '08:30',
  journeyLimit: 30,
  walkMinutes: 5,
  includeRail: true,
  includeTransfers: true,
};

const ready = (data = coverageResponse()): ReadyCoverage => ({
  phase: 'ready',
  data,
  includeTransfers: true,
  origin: home,
});

/** A benchmark whose average is 1.6 times the own area and whose best district has twice the own area. */
function benchmarkFor(areaKm2: number): AccessBenchmarkResponse {
  const day = {
    best: {
      name: 'Wrzeszcz',
      city: 'Gdańsk',
      areaKm2: areaKm2 * 2,
      districtsReached: 4,
      bestTime: '08:00',
    },
    average: { areaKm2: areaKm2 / 1.6, districtsReached: 2 },
    districtCount: 40,
  };
  return {
    minimumTransfer: 2,
    dates: { workday: '2030-01-02', sunday: '2030-01-06' },
    journeyLimit: 30,
    walkMinutes: 5,
    includeTransfers: true,
    workday: day,
    sunday: day,
  };
}

function renderOverlay(props: Parameters<typeof ResultSummaryOverlay>[0]) {
  const i18n = createInstance();
  void i18n.use(initReactI18next).init({
    lng: 'en',
    resources: mapResources,
    defaultNS: MAP_NS,
    interpolation: { escapeValue: false },
  });
  return render(
    <I18nextProvider i18n={i18n}>
      <ResultSummaryOverlay {...props} />
    </I18nextProvider>,
  );
}

describe('ResultSummaryOverlay', () => {
  it('shows the collapsed row with bars, then the comparison when expanded', async () => {
    const user = userEvent.setup();
    const access = summarizeAccess(ready(), options, null);
    renderOverlay({ options, ready: ready(), benchmark: benchmarkFor(access.areaKm2) });

    expect(screen.getByText('Area')).toBeTruthy();
    expect(screen.getByText('Districts reached')).toBeTruthy();
    expect(screen.getByText(/^\d+\.\d km²$/)).toBeTruthy();
    expect(screen.getByText(/^\d+\/\d+$/)).toBeTruthy();
    expect(screen.queryByText('Reachable area')).toBeNull();
    expect(screen.getAllByRole('progressbar')).toHaveLength(2);

    await user.click(screen.getByRole('button', { name: 'Show details' }));

    expect(screen.getByText('Reachable area')).toBeTruthy();
    expect(screen.queryByText('Area')).toBeNull();
    expect(screen.getByText('+60% vs average')).toBeTruthy();
    const bars = screen.getAllByRole('progressbar', { name: 'Share of the best district' });
    expect(bars).toHaveLength(2);
    expect(Number(bars[0].getAttribute('value'))).toBeCloseTo(50);
    expect(
      screen.getByText(/^You \d+\.\d km² · Average \d+\.\d km² · Best \d+\.\d km²$/),
    ).toBeTruthy();
    expect(screen.getByText(/^You \d+ · Average 2 · Best 4$/)).toBeTruthy();
  });

  it('shows only the own values on a Saturday', async () => {
    const user = userEvent.setup();
    const saturday = { ...options, date: '2030-01-05' };
    renderOverlay({ options: saturday, ready: ready(), benchmark: benchmarkFor(0.4) });

    expect(screen.queryByRole('progressbar')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Show details' }));

    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.queryByText(/vs average/)).toBeNull();
    expect(screen.queryByText(/^You /)).toBeNull();
  });

  it('shows only the own values when no benchmark applies', async () => {
    const user = userEvent.setup();
    renderOverlay({ options, ready: ready(), benchmark: null });

    expect(screen.queryByRole('progressbar')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Show details' }));

    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.queryByText(/^You /)).toBeNull();
  });

  it('reads zero when no origin stops are in range, with the status message', async () => {
    renderOverlay({
      options,
      ready: ready(coverageResponse({ status: 'no_origin_stops' })),
      benchmark: null,
    });

    expect(screen.getByText('0 km²')).toBeTruthy();
    expect(screen.getByText(/^0\/\d+$/)).toBeTruthy();
    expect(screen.getByText('No stops within walking time of the address.')).toBeTruthy();
  });
});
