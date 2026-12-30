import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createInstance } from 'i18next';
import { PurposeUIProvider } from '@ksojecki/purpose-ui/provider';
import { tablerIcons } from '@ksojecki/purpose-ui/tabler-icons';
import { I18nextProvider, initReactI18next } from 'react-i18next';
import type { AccessBenchmarkResponse } from '@ksojecki/transport-heat-map-shared';
import { describe, expect, it } from 'vitest';
import type { PlaceReach } from '@ksojecki/transport-heat-map-shared/places';
import type { PlaceAccess } from '../hooks/useResultSummary';
import { mapResources, MAP_NS } from '../i18n';
import { defaultTravelOptions, type TravelOptions } from '../hooks/useTravelOptions';
import { coverageResponse, home } from '../map-page-fixtures.test-utils';
import {
  ResultSummaryOverlay,
  SheetResultDetails,
  sheetSummary,
  type ReadyCoverage,
} from './ResultSummary';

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

const town = (name: string, areaKm2: number, share: number): PlaceReach => ({
  name,
  kind: 'town',
  areaKm2,
  share,
});

const gdansk: PlaceAccess = {
  own: town('Gdańsk', 12.34, 0.047),
  towns: [town('Sopot', 3, 0.17), town('Pruszcz Gdański', 0.04, 0.002)],
};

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

const benchmark = benchmarkFor(0.4);

function Sheet(props: Parameters<typeof SheetResultDetails>[0]) {
  return (
    <>
      {sheetSummary(props)}
      <SheetResultDetails {...props} />
    </>
  );
}

/** jsdom has no matchMedia, so the desktop card is the default; the sheet is rendered directly. */
function renderSummary(
  size: 'desktop' | 'mobile',
  overrides: Partial<Parameters<typeof ResultSummaryOverlay>[0]> = {},
  language = 'en',
) {
  const i18n = createInstance();
  void i18n.use(initReactI18next).init({
    lng: language,
    resources: mapResources,
    defaultNS: MAP_NS,
    interpolation: { escapeValue: false },
  });
  const Summary = size === 'desktop' ? ResultSummaryOverlay : Sheet;

  return render(
    <I18nextProvider i18n={i18n}>
      <PurposeUIProvider icons={tablerIcons}>
        <Summary
          benchmark={benchmark}
          options={options}
          places={gdansk}
          ready={ready()}
          {...overrides}
        />
      </PurposeUIProvider>
    </I18nextProvider>,
  );
}

const terms = () => screen.getAllByRole('term').map((term) => term.textContent);

const texts = {
  en: {
    expand: 'Show details',
    collapse: 'Hide details',
    share: '5% of the town’s area',
    others: '2 other towns reached',
    tricity: 'Compared with Tricity districts',
    rows: [
      '12.3 km² · 5% of the town’s area',
      '3 km² · 17% of the town’s area',
      '0 km² · <1% of the town’s area',
    ],
  },
  pl: {
    expand: 'Pokaż szczegóły',
    collapse: 'Ukryj szczegóły',
    share: '5% powierzchni miasta',
    others: '2 inne miasta w zasięgu',
    tricity: 'Na tle dzielnic Trójmiasta',
    rows: [
      '12,3 km² · 5% powierzchni miasta',
      '3 km² · 17% powierzchni miasta',
      '0 km² · <1% powierzchni miasta',
    ],
  },
};

describe('result summary', () => {
  describe.each(['desktop', 'mobile'] as const)('%s', (size) => {
    it.each(['en', 'pl'] as const)('collapses and expands the places (%s)', async (language) => {
      const user = userEvent.setup();
      const expected = texts[language];
      renderSummary(size, {}, language);

      expect(screen.getByText('Gdańsk')).toBeTruthy();
      expect(screen.getByText(expected.share)).toBeTruthy();
      expect(screen.getByText(expected.others)).toBeTruthy();
      expect(screen.queryByRole('term')).toBeNull();
      expect(screen.queryByText(expected.tricity)).toBeNull();

      const toggle = screen.getByRole('button', { name: expected.expand });
      expect(toggle.getAttribute('aria-expanded')).toBe('false');
      toggle.focus();
      await user.keyboard('{Enter}');

      expect(terms().slice(0, 3)).toEqual(['Gdańsk', 'Sopot', 'Pruszcz Gdański']);

      for (const row of expected.rows) {
        expect(screen.getByText(row)).toBeTruthy();
      }

      expect(screen.getByText(expected.tricity)).toBeTruthy();
      expect(
        screen.getByRole('button', { name: expected.collapse }).getAttribute('aria-expanded'),
      ).toBe('true');
    });

    it.each([
      ['en', '1 town reached', 'gmina Bytów', '10% of the gmina’s area'],
      ['pl', '1 miasto w zasięgu', 'gmina Bytów', '10% powierzchni gminy'],
    ])('names a gmina and counts without an own place (%s)', (language, count, name, share) => {
      const gmina: PlaceReach = { name: 'Bytów', kind: 'gmina', areaKm2: 20, share: 0.1 };
      const { unmount } = renderSummary(size, { places: { own: gmina, towns: [] } }, language);

      expect(screen.getByText(name)).toBeTruthy();
      expect(screen.getByText(share)).toBeTruthy();
      expect(screen.queryByText(/reached|w zasięgu/)).toBeNull();
      unmount();

      renderSummary(size, { places: { own: null, towns: [town('Malbork', 2, 0.1)] } }, language);
      expect(screen.getByText(count)).toBeTruthy();
    });

    it('uses the Polish form for five towns', () => {
      const towns = ['Ustka', 'Lębork', 'Reda', 'Rumia', 'Puck'].map((name) => town(name, 1, 0.1));
      renderSummary(size, { places: { own: gdansk.own, towns } }, 'pl');

      expect(screen.getByText('5 innych miast w zasięgu')).toBeTruthy();
    });

    it.each(['en', 'pl'] as const)(
      'shows no Tricity figures from Słupsk (%s)',
      async (language) => {
        const user = userEvent.setup();
        renderSummary(size, { places: { own: town('Słupsk', 5, 0.1), towns: [] } }, language);
        await user.click(screen.getByRole('button', { name: texts[language].expand }));

        expect(terms()).toEqual(['Słupsk']);
        expect(screen.queryByText(texts[language].tricity)).toBeNull();
        expect(screen.queryByRole('progressbar')).toBeNull();
        expect(screen.queryByText(/Trójmie|Tricity|vs average|średniej/)).toBeNull();
      },
    );
  });

  it('compares a start in Gdańsk with the average and best district', async () => {
    const user = userEvent.setup();
    renderSummary('desktop');
    await user.click(screen.getByRole('button', { name: 'Show details' }));

    const region = screen.getByRole('region', { name: 'Reachable places' });
    expect(within(region).getByText('Area in the Tricity')).toBeTruthy();
    expect(within(region).getByText('Districts reached')).toBeTruthy();
    expect(screen.getAllByRole('progressbar', { name: 'Share of the best district' })).toHaveLength(
      2,
    );
    expect(
      screen.getByText(/^You \d+(\.\d)? km² · Average 0\.3 km² · Best 0\.8 km²$/),
    ).toBeTruthy();
    expect(screen.getByText(/^You \d+ · Average 2 · Best 4$/)).toBeTruthy();
  });

  it('shows only places on a Saturday, which has no benchmark', async () => {
    const user = userEvent.setup();
    renderSummary('desktop', { options: { ...options, date: '2030-01-05' } });
    await user.click(screen.getByRole('button', { name: 'Show details' }));

    expect(terms()).toHaveLength(3);
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.queryByText('Compared with Tricity districts')).toBeNull();
  });

  it('keeps the status message while the boundaries load or fail', () => {
    const noStops = ready(coverageResponse({ status: 'no_origin_stops' }));
    const { unmount } = renderSummary('desktop', { places: undefined, ready: noStops });

    expect(screen.getByText('Loading places')).toBeTruthy();
    expect(screen.getByRole('button').hasAttribute('disabled')).toBe(true);
    unmount();

    renderSummary('desktop', { places: null, ready: noStops });
    expect(screen.getByText('Could not load town and gmina boundaries.')).toBeTruthy();
    expect(screen.getByText('No stops within walking time of the address.')).toBeTruthy();
  });
});
