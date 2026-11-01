import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ROUTING_NS } from '../i18n';
import { DISTANCE_GRADIENT_COLORS } from '../utils/journey';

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

export function MapLegend({ includeRail }: { includeRail: boolean }) {
  const { t } = useTranslation(ROUTING_NS);

  return (
    <details className="group rounded-box bg-base-100/60 p-2 text-xs backdrop-blur-sm">
      <summary className="cursor-pointer list-none text-sm font-medium after:ml-2 after:content-['▸'] group-open:after:content-['▾']">
        {t('map.title')}
      </summary>
      <ul aria-label={t('legend.aria')} className="mt-2 grid gap-1.5 text-base-content/70">
        <LegendItem
          swatch={
            <i
              aria-hidden="true"
              className="inline-block h-2.5 w-14 shrink-0 rounded-full"
              style={{
                backgroundImage: `linear-gradient(to right, ${DISTANCE_GRADIENT_COLORS.join(', ')})`,
              }}
            />
          }
        >
          {t('legend.gradient')}
        </LegendItem>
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
  );
}
