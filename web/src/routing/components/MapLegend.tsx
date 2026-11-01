import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Card } from '@ksojecki/platform-ui';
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

export function MapLegend({ includeRail }: { includeRail: boolean }) {
  const { t } = useTranslation(ROUTING_NS);

  return (
    <Card className="card-sm" title={t('map.title')}>
      <ul aria-label={t('legend.aria')} className="grid gap-1.5 text-xs text-base-content/70">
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
        <LegendItem>{t('legend.points')}</LegendItem>
      </ul>
    </Card>
  );
}
