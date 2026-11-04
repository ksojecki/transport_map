import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@ksojecki/platform-ui/actions';
import { TbChevronDown } from '@ksojecki/platform-ui/icons';
import { Badge, Progress } from '@ksojecki/platform-ui/feedback';
import { Metric, MetricGroup } from '@ksojecki/platform-ui/data';
import { Card } from '@ksojecki/platform-ui/layout';
import { Paragraph } from '@ksojecki/platform-ui/typography';
import type { AccessBenchmarkResponse } from '@ksojecki/transport-heat-map-shared';
import { useAppLocale } from '@ksojecki/platform-web-platform';
import { summarizeAccess, type AccessComparison, type AccessSummary } from '../accessSummary';
import { MAP_NS } from '../i18n';
import { formatCount } from '../journey';
import { useIsDesktop } from '../hooks/useIsDesktop';
import type { CoverageState } from '../hooks/useCoverage';
import type { TravelOptions } from '../hooks/useTravelOptions';

export type ReadyCoverage = Extract<CoverageState, { phase: 'ready' }>;

/** A search with no stops in range is a valid result and reads as 0, like any other count. */
export function hasStopCount(ready: ReadyCoverage | null): ready is ReadyCoverage {
  return ready?.data.status === 'ok' || ready?.data.status === 'no_origin_stops';
}

const ONE_DECIMAL: Intl.NumberFormatOptions = { maximumFractionDigits: 1 };
const PERCENT: Intl.NumberFormatOptions = { style: 'percent', signDisplay: 'exceptZero' };

interface ResultSummaryProps {
  options: TravelOptions;
  ready: ReadyCoverage | null;
}

interface OverlayProps extends ResultSummaryProps {
  /** `undefined` while the benchmark is loading, `null` when none exists for these settings. */
  benchmark: AccessBenchmarkResponse | null | undefined;
}

/** Collapsed header text for the mobile sheet: the reachable area and districts, shown in a badge. */
function SummaryBadge({ access, options }: { access: AccessSummary; options: TravelOptions }) {
  const { t } = useTranslation(MAP_NS);
  const locale = useAppLocale();
  return (
    <Badge
      className="max-w-full truncate"
      purpose={access.districtsReached > 0 ? 'success' : 'neutral'}
      variant="soft"
    >
      {t('overlay.summary', {
        area: formatCount(access.areaKm2, locale, ONE_DECIMAL),
        districts: access.districtsReached,
        total: access.districtCount,
        minutes: options.journeyLimit,
      })}
    </Badge>
  );
}

/** Above the Tricity average reads as success, below as warning; within 5% or without an average stays neutral. */
function comparisonPurpose(ratio: number | null): 'success' | 'warning' | 'neutral' {
  if (ratio === null || Math.abs(ratio - 1) <= 0.05) {
    return 'neutral';
  }
  return ratio > 1 ? 'success' : 'warning';
}

interface FigureComparison {
  own: number;
  vsAverage: number | null;
  shareOfBest: number | null;
  average: number;
  best: number;
}

function areaComparison(access: AccessSummary, comparison: AccessComparison): FigureComparison {
  return {
    own: access.areaKm2,
    vsAverage: comparison.areaVsAverage,
    shareOfBest: comparison.areaShareOfBest,
    average: comparison.average.areaKm2,
    best: comparison.best.areaKm2,
  };
}

function districtsComparison(
  access: AccessSummary,
  comparison: AccessComparison,
): FigureComparison {
  return {
    own: access.districtsReached,
    vsAverage: comparison.districtsVsAverage,
    shareOfBest: comparison.districtsShareOfBest,
    average: comparison.average.districtsReached,
    best: comparison.best.districtsReached,
  };
}

/** Fill is this figure's share of the best district, the tick marks the average. Renders nothing without a best. */
function ComparisonBar({ comparison }: { comparison: FigureComparison }) {
  const { t } = useTranslation(MAP_NS);
  if (comparison.shareOfBest === null) {
    return null;
  }
  return (
    <div className="min-w-0 flex-1">
      <Progress
        label={t('overlay.shareOfBest')}
        marker={(comparison.average / comparison.best) * 100}
        purpose={comparisonPurpose(comparison.vsAverage)}
        value={comparison.shareOfBest * 100}
      />
    </div>
  );
}

/** One collapsed figure: a muted label above its bar and value. */
function CompactFigure({
  comparison,
  label,
  value,
}: {
  comparison: FigureComparison | null;
  label: string;
  value: string;
}) {
  return (
    <div className="grid min-w-0 gap-1">
      <Paragraph className="truncate text-xs" tone="muted">
        {label}
      </Paragraph>
      <div className="flex min-w-0 items-center gap-2">
        {comparison ? <ComparisonBar comparison={comparison} /> : null}
        <span className="font-semibold whitespace-nowrap">{value}</span>
      </div>
    </div>
  );
}

interface AccessFigureProps {
  label: string;
  value: string;
  unit: 'km2' | 'count';
  comparison: FigureComparison | null;
}

/** One expanded figure; with a comparison it adds the difference to average, the bar and a legend. */
function AccessFigure({ label, value, unit, comparison }: AccessFigureProps) {
  const { t } = useTranslation(MAP_NS);
  const locale = useAppLocale();
  if (!comparison) {
    return <Metric className="p-0" label={label} value={value} />;
  }
  const amount = (n: number) => {
    const text = formatCount(n, locale, ONE_DECIMAL);
    return unit === 'km2' ? t('overlay.areaValue', { value: text }) : text;
  };
  return (
    <Metric
      className="p-0"
      description={
        <div className="grid gap-2">
          {comparison.vsAverage === null ? null : (
            <Badge
              className="justify-self-start"
              purpose={comparisonPurpose(comparison.vsAverage)}
              size="sm"
              variant="soft"
            >
              {t('overlay.vsAverage', {
                percent: formatCount(comparison.vsAverage - 1, locale, PERCENT),
              })}
            </Badge>
          )}
          <ComparisonBar comparison={comparison} />
          <Paragraph className="text-xs" tone="muted">
            {t('overlay.legend', {
              you: amount(comparison.own),
              average: amount(comparison.average),
              best: amount(comparison.best),
            })}
          </Paragraph>
        </div>
      }
      label={label}
      value={value}
    />
  );
}

/** Collapsed card body: the two figures side by side. */
function CompactSummary({ access }: { access: AccessSummary }) {
  const { t } = useTranslation(MAP_NS);
  const locale = useAppLocale();
  const { comparison } = access;
  return (
    <div className="grid grid-cols-2 gap-3">
      <CompactFigure
        comparison={comparison ? areaComparison(access, comparison) : null}
        label={t('overlay.areaLabel')}
        value={t('overlay.areaValue', {
          value: formatCount(access.areaKm2, locale, ONE_DECIMAL),
        })}
      />
      <CompactFigure
        comparison={comparison ? districtsComparison(access, comparison) : null}
        label={t('overlay.districtsReached')}
        value={t('overlay.districtsCompact', {
          reached: access.districtsReached,
          total: access.districtCount,
        })}
      />
    </div>
  );
}

/** Expanded card body: one metric block per figure. */
function AccessDetails({ access }: { access: AccessSummary }) {
  const { t } = useTranslation(MAP_NS);
  const locale = useAppLocale();
  const { comparison } = access;
  return (
    <MetricGroup vertical>
      <AccessFigure
        comparison={comparison ? areaComparison(access, comparison) : null}
        label={t('overlay.reachableArea')}
        unit="km2"
        value={t('overlay.areaValue', {
          value: formatCount(access.areaKm2, locale, ONE_DECIMAL),
        })}
      />
      <AccessFigure
        comparison={comparison ? districtsComparison(access, comparison) : null}
        label={t('overlay.districtsReached')}
        unit="count"
        value={t('overlay.districtsValue', {
          reached: access.districtsReached,
          total: access.districtCount,
        })}
      />
    </MetricGroup>
  );
}

/** Desktop result card in the top right corner of the map; expands to show the access details. */
export function ResultSummaryOverlay({ options, ready, benchmark }: OverlayProps) {
  const { t } = useTranslation(MAP_NS);
  const [expanded, setExpanded] = useState(false);
  const isDesktop = useIsDesktop();
  if (!isDesktop || !hasStopCount(ready)) {
    return null;
  }
  const access = summarizeAccess(ready, options, benchmark ?? null);

  return (
    <div className="absolute top-6 right-6 z-[1000] w-96 max-w-[calc(100%-3rem)]">
      <Card size="sm">
        <div className={`flex gap-2 ${expanded ? 'items-start' : 'items-center'}`}>
          <div className="grid min-w-0 flex-1 gap-2">
            {ready.data.destinations.length === 0 ? (
              <Paragraph className="text-xs" tone="muted">
                {t('results.status.no_origin_stops')}
              </Paragraph>
            ) : null}
            {expanded ? <AccessDetails access={access} /> : <CompactSummary access={access} />}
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
      </Card>
    </div>
  );
}

/** The header line, or null so the sheet renders no empty description. */
export function sheetSummary(options: TravelOptions, ready: ReadyCoverage | null) {
  if (!hasStopCount(ready)) {
    return null;
  }
  return (
    <span className="flex items-center justify-center text-sm font-normal">
      <SummaryBadge access={summarizeAccess(ready, options, null)} options={options} />
    </span>
  );
}
