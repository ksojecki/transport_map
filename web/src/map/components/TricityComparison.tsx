import { useTranslation } from 'react-i18next';
import { Badge, Progress } from '@ksojecki/purpose-ui/feedback';
import { Metric, MetricGroup } from '@ksojecki/purpose-ui/data';
import { Paragraph } from '@ksojecki/purpose-ui/typography';
import { useAppLocale } from '../../i18n/useAppLocale';
import type { TricityComparison } from '../accessSummary';
import { MAP_NS } from '../i18n';
import { formatCount } from '../journey';

const ONE_DECIMAL: Intl.NumberFormatOptions = { maximumFractionDigits: 1 };
const PERCENT: Intl.NumberFormatOptions = { style: 'percent', signDisplay: 'exceptZero' };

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

function areaComparison(comparison: TricityComparison): FigureComparison {
  return {
    own: comparison.areaKm2,
    vsAverage: comparison.areaVsAverage,
    shareOfBest: comparison.areaShareOfBest,
    average: comparison.average.areaKm2,
    best: comparison.best.areaKm2,
  };
}

function districtsComparison(comparison: TricityComparison): FigureComparison {
  return {
    own: comparison.districtsReached,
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

interface AccessFigureProps {
  label: string;
  value: string;
  unit: 'km2' | 'count';
  comparison: FigureComparison;
}

/** One figure with the difference to average, the bar and a legend. */
function AccessFigure({ label, value, unit, comparison }: AccessFigureProps) {
  const { t } = useTranslation(MAP_NS);
  const locale = useAppLocale();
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

/** The result's Tricity figures against the average and best district. */
export function TricityComparisonDetails({ comparison }: { comparison: TricityComparison }) {
  const { t } = useTranslation(MAP_NS);
  const locale = useAppLocale();

  return (
    <div className="grid gap-2">
      <Paragraph className="text-sm font-semibold">{t('overlay.tricityTitle')}</Paragraph>
      <MetricGroup vertical>
        <AccessFigure
          comparison={areaComparison(comparison)}
          label={t('overlay.tricityArea')}
          unit="km2"
          value={t('overlay.areaValue', {
            value: formatCount(comparison.areaKm2, locale, ONE_DECIMAL),
          })}
        />
        <AccessFigure
          comparison={districtsComparison(comparison)}
          label={t('overlay.districtsReached')}
          unit="count"
          value={t('overlay.districtsValue', {
            reached: comparison.districtsReached,
            total: comparison.districtCount,
          })}
        />
      </MetricGroup>
    </div>
  );
}
