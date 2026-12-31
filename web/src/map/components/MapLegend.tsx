import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from '@ksojecki/purpose-ui/navigation';
import { dataSourceLinks, projectConfig } from '../../projectConfig';
import { useIsDesktop } from '../hooks/useIsDesktop';
import { MAP_NS } from '../i18n';
import { DISTANCE_GRADIENT_COLORS, MAX_JOURNEY_MINUTES } from '../journey';

const OSM_COPYRIGHT_URL = 'https://www.openstreetmap.org/copyright';
const PROTOMAPS_URL = 'https://protomaps.com';
const LEAFLET_URL = 'https://leafletjs.com';

// Display name per GTFS operator; the URL comes from the shared source links.
const TIMETABLE_OPERATORS = [
  { label: 'ZTM Gdańsk', name: 'ZTM Gdańsk' },
  { label: 'ZKM Gdynia', name: 'ZKM Gdynia' },
  { label: 'SKM', name: 'SKM' },
  { label: 'MZK Wejherowo', name: 'MZK Wejherowo' },
  { label: 'ZIM Słupsk', name: 'ZIM Słupsk' },
  { label: 'Komunikacja Miejska Tczew', name: 'Komunikacja Miejska Tczew' },
  { label: 'Komunikacja Miejska Bytów', name: 'Komunikacja Miejska Bytów' },
  // Last, so that the liability notice after the list reads as its own.
  { label: 'POLREGIO', name: 'POLREGIO S.A.' },
].map(({ label, name }) => {
  const source = dataSourceLinks.find((link) => link.label === label);

  return { name, to: source?.to ?? '', unofficial: source?.unofficial };
});

function LegendItem({ children, swatch }: { children: ReactNode; swatch?: ReactNode }) {
  return (
    <li className="flex items-center gap-2">
      {swatch}
      <span>{children}</span>
    </li>
  );
}

type RouteAccent = 'tram' | 'bus' | 'trolleybus' | 'rail' | 'walk';

// Literal class names so Tailwind's scanner picks them up; tokens live in styles.css.
const ROUTE_ACCENT_CLASS_NAMES: Record<RouteAccent, string> = {
  tram: 'border-route-tram',
  bus: 'border-route-bus',
  trolleybus: 'border-route-trolleybus',
  rail: 'border-route-rail',
  walk: 'border-route-walk',
};

const lineSwatch = (accent: RouteAccent) => (
  <i
    aria-hidden="true"
    className={`inline-block w-7 shrink-0 border-t-[5px] ${ROUTE_ACCENT_CLASS_NAMES[accent]}`}
  />
);

// Stops are filled circles; transfer locations get a white outline.
const dotSwatch = (transfer: boolean) => (
  <i
    aria-hidden="true"
    className={`inline-block size-3.5 shrink-0 rounded-full bg-base-content ${
      transfer ? 'border-2 border-white shadow-sm' : ''
    }`}
  />
);

/** Data credits and licence notices. Always visible, never behind a toggle. */
export function MapCredits() {
  const { t } = useTranslation(MAP_NS);

  return (
    <p className="text-base-content/60">
      <Link rel="noreferrer" target="_blank" to={OSM_COPYRIGHT_URL}>
        {t('legend.credits.osm')}
      </Link>
      {' · '}
      <Link rel="noreferrer" target="_blank" to={PROTOMAPS_URL}>
        Protomaps
      </Link>
      {' · '}
      <Link rel="noreferrer" target="_blank" to={LEAFLET_URL}>
        Leaflet
      </Link>
      {' · '}
      <span>
        {t('legend.credits.timetablesLead')}{' '}
        {TIMETABLE_OPERATORS.map(({ name, to, unofficial }, index) => (
          <span key={name}>
            {index > 0 ? ', ' : null}
            <Link rel="noreferrer" target="_blank" to={to}>
              {name}
            </Link>
            {unofficial ? ` (${t('legend.credits.unofficial')})` : null}
          </span>
        ))}{' '}
        {t('legend.credits.timetablesDisclaimer')}
      </span>
      {' · '}
      <Link to={{ pathname: projectConfig.routes.home, hash: 'zrodla' }}>
        {t('legend.credits.sources')}
      </Link>
    </p>
  );
}

/** Phone credits in their own box over the map, hidden while the search sheet is open. */
export function MapCreditsBox({ hidden, children }: { hidden: boolean; children?: ReactNode }) {
  const isDesktop = useIsDesktop();
  if (isDesktop || hidden) {
    return null;
  }
  return (
    <div className="absolute inset-x-3 bottom-3 z-[1000] rounded-box bg-base-100/70 p-2 text-[11px] leading-tight backdrop-blur-sm">
      {children ?? <MapCredits />}
    </div>
  );
}

/** Collapsible legend in its own floating card. */
export function MapLegend({ includeRail }: { includeRail: boolean }) {
  const { t } = useTranslation(MAP_NS);

  return (
    <div className="grid gap-1 rounded-box bg-base-100/70 p-2 text-[11px] leading-tight backdrop-blur-sm">
      <details className="group">
        <summary className="cursor-pointer list-none text-xs font-medium after:ml-2 after:content-['▸'] group-open:after:content-['▾']">
          {t('legend.title')}
        </summary>
        <ul
          aria-label={t('legend.aria')}
          className="mt-2 grid max-w-56 gap-1.5 text-base-content/70"
        >
          <li className="grid gap-1">
            <span>{t('legend.travelTime')}</span>
            <i
              aria-hidden="true"
              className="block h-2.5 w-full rounded-full"
              style={{
                backgroundImage: `linear-gradient(to right, ${DISTANCE_GRADIENT_COLORS.join(', ')})`,
              }}
            />
            <span className="flex justify-between">
              <span>0</span>
              <span>{t('travel.minutes', { value: MAX_JOURNEY_MINUTES })}</span>
            </span>
          </li>
          <LegendItem swatch={lineSwatch('tram')}>{t('legend.tram')}</LegendItem>
          <LegendItem swatch={lineSwatch('bus')}>{t('legend.bus')}</LegendItem>
          <LegendItem swatch={lineSwatch('trolleybus')}>{t('legend.trolleybus')}</LegendItem>
          {includeRail ? (
            <LegendItem swatch={lineSwatch('rail')}>{t('legend.rail')}</LegendItem>
          ) : null}
          <LegendItem swatch={lineSwatch('walk')}>{t('legend.walk')}</LegendItem>
          <LegendItem swatch={dotSwatch(false)}>{t('legend.stop')}</LegendItem>
          <LegendItem swatch={dotSwatch(true)}>{t('legend.transfer')}</LegendItem>
        </ul>
      </details>
    </div>
  );
}
