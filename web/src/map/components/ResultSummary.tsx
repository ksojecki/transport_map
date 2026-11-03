import { Fragment, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@ksojecki/platform-ui/actions';
import { TbChevronDown } from '@ksojecki/platform-ui/icons';
import { Badge } from '@ksojecki/platform-ui/feedback';
import { Card } from '@ksojecki/platform-ui/layout';
import { Paragraph } from '@ksojecki/platform-ui/typography';
import { MAP_NS } from '../i18n';
import { useIsDesktop } from '../hooks/useIsDesktop';
import type { CoverageState } from '../hooks/useCoverage';
import type { TravelOptions } from '../hooks/useTravelOptions';

export type ReadyCoverage = Extract<CoverageState, { phase: 'ready' }>;

/** A search with no stops in range is a valid result and reads as 0, like any other count. */
export function hasStopCount(ready: ReadyCoverage | null): ready is ReadyCoverage {
  return ready?.data.status === 'ok' || ready?.data.status === 'no_origin_stops';
}

interface ResultSummaryProps {
  options: TravelOptions;
  ready: ReadyCoverage | null;
}

/** Desktop result card in the top right corner of the map; expands to show the breakdown. */
export function ResultSummaryOverlay({ options, ready }: ResultSummaryProps) {
  const { t } = useTranslation(MAP_NS);
  const [expanded, setExpanded] = useState(false);
  const isDesktop = useIsDesktop();
  if (!isDesktop || !hasStopCount(ready)) {
    return null;
  }
  const { destinations, originStops } = ready.data;
  const direct = destinations.filter(({ journey }) => journey.kind === 'direct').length;
  const rows = [
    [t('overlay.directStops'), direct],
    [t('overlay.transferStops'), destinations.length - direct],
    [t('overlay.originStops'), originStops.length],
  ] as const;

  return (
    <div className="absolute top-6 right-6 z-[1000] w-max max-w-[calc(100%-3rem)] min-w-64">
      <Card size="sm">
        <div className="grid gap-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <Badge purpose={destinations.length > 0 ? 'success' : 'neutral'} variant="soft">
                {destinations.length}
              </Badge>
              <span className="truncate">
                {t('overlay.reachableStops')} ·{' '}
                {t('travel.minutes', { value: options.journeyLimit })}
              </span>
            </div>
            <Button
              aria-expanded={expanded}
              aria-label={t(expanded ? 'overlay.collapse' : 'overlay.expand')}
              onClick={() => setExpanded((value) => !value)}
              size="sm"
              square
              tone="default"
            >
              <TbChevronDown
                aria-hidden="true"
                className={`size-5 transition-transform ${expanded ? 'rotate-180' : ''}`}
              />
            </Button>
          </div>
          {destinations.length === 0 ? (
            <Paragraph className="text-xs" tone="muted">
              {t('results.status.no_origin_stops')}
            </Paragraph>
          ) : null}
          {expanded ? (
            <div className="grid gap-1">
              <Paragraph className="truncate text-xs" tone="muted">
                {ready.origin.address}
              </Paragraph>
              <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 text-sm">
                {rows.map(([label, value]) => (
                  <Fragment key={label}>
                    <dt className="text-base-content/70">{label}</dt>
                    <dd className="font-bold tabular-nums">{value}</dd>
                  </Fragment>
                ))}
              </dl>
            </div>
          ) : null}
        </div>
      </Card>
    </div>
  );
}

/** One-line result for the collapsed phone sheet header. */
function ResultSummaryLine({ options, ready }: ResultSummaryProps) {
  const { t } = useTranslation(MAP_NS);
  if (!hasStopCount(ready)) {
    return null;
  }
  return (
    <span className="flex items-center justify-center gap-2 text-sm font-normal">
      <Badge purpose={ready.data.destinations.length > 0 ? 'success' : 'neutral'} variant="soft">
        {ready.data.destinations.length}
      </Badge>
      <span className="truncate">
        {t('overlay.reachableStops')} · {t('travel.minutes', { value: options.journeyLimit })}
      </span>
    </span>
  );
}

/** The header line, or null so the sheet renders no empty description. */
export function sheetSummary(options: TravelOptions, ready: ReadyCoverage | null) {
  return hasStopCount(ready) ? <ResultSummaryLine options={options} ready={ready} /> : null;
}
