import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { DatePicker, SegmentedControl, Switch, TimePicker } from '@ksojecki/purpose-ui/forms';
import { Disclosure } from '@ksojecki/purpose-ui/layout';
import { Heading, Paragraph } from '@ksojecki/purpose-ui/typography';
import type { CoverageTiming, TimingMode } from '@ksojecki/transport-heat-map-shared';
import { ROUTE_LINES_MODES, type RouteLinesMode } from '../draw/routeLinesMode';
import type { TravelOptions } from '../hooks/useTravelOptions';
import { MAP_NS } from '../i18n';
import { formatCount, walkMeters } from '../journey';
import { formatDate, type AppLocale } from '../../i18n/locale';
import { useAppLocale } from '../../i18n/useAppLocale';
import { RangeField } from './TravelFields';

const JOURNEY_LIMIT_PRESETS = [20, 30, 60, 90];
const TIMING_MODES: readonly TimingMode[] = ['scheduled', 'typical', 'pessimistic'];

const PROVIDER_LABELS: Record<string, string> = {
  gdansk: 'ZTM Gdańsk',
  gdynia: 'ZKM Gdynia',
  skm: 'SKM',
  polregio: 'POLREGIO',
};

function formatProviderName(provider: string): string {
  return PROVIDER_LABELS[provider] ?? provider.toUpperCase();
}

export interface RouteLinesControl {
  mode: RouteLinesMode;
  onChange: (mode: RouteLinesMode) => void;
}

export interface TravelOptionsPanelProps {
  onChange: <K extends keyof TravelOptions>(key: K, value: TravelOptions[K]) => void;
  options: TravelOptions;
  availability: { start: string | null; end: string | null; observedTimingAvailable?: boolean };
  disabled?: boolean;
  routeLines: RouteLinesControl;
  timing?: CoverageTiming;
}

type SectionProps = Omit<TravelOptionsPanelProps, 'routeLines'>;

function WalkSettings({ onChange, options }: SectionProps) {
  const { t } = useTranslation(MAP_NS);
  const locale = useAppLocale();

  return (
    <>
      <RangeField
        help={`${t('travel.walkHint')} ${t('travel.hint')}`}
        label={t('travel.walk')}
        max={15}
        min={5}
        step={5}
        onChange={(value) => onChange('walkMinutes', value)}
        value={options.walkMinutes}
        hint={t('travel.walkDistance', {
          meters: formatCount(walkMeters(options.walkMinutes), locale),
        })}
        valueLabel={t('travel.minutes', { value: options.walkMinutes })}
      />
    </>
  );
}

/** Short weekday, date and time, e.g. "Wed 05.11.2026 · 07:00". */
function formatWhen(date: string, time: string, locale: AppLocale) {
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format(
    new Date(`${date}T12:00:00Z`),
  );
  return `${weekday} ${formatDate(date, locale)} · ${time}`;
}

function DateTimeSettings({ onChange, options, availability, disabled }: SectionProps) {
  const { t } = useTranslation(MAP_NS);
  const locale = useAppLocale();
  const dateId = useId();
  const timeId = useId();
  const lastDay = options.date === availability.end;

  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1 text-sm">
          <label htmlFor={dateId}>{t('travel.date')}</label>
          <DatePicker
            id={dateId}
            locale={locale}
            nextLabel={t('travel.nextMonth')}
            previousLabel={t('travel.previousMonth')}
            min={availability.start ?? undefined}
            max={availability.end ?? undefined}
            disabled={disabled}
            onChange={(value) => onChange('date', value)}
            value={options.date}
          />
        </div>
        <div className="flex flex-col gap-1 text-sm">
          <label htmlFor={timeId}>{t('travel.time')}</label>
          <TimePicker
            changeHourLabel={t('travel.changeHour')}
            disabled={disabled}
            id={timeId}
            label={t('travel.time')}
            max={lastDay ? '22:30' : '23:59'}
            onChange={(value) => onChange('time', value)}
            selectHourLabel={t('travel.selectHour')}
            selectMinuteLabel={t('travel.selectMinute')}
            value={options.time}
          />
        </div>
      </div>
    </>
  );
}

function LayerSettings({
  onChange,
  options,
  routeLines,
}: Omit<TravelOptionsPanelProps, 'availability'>) {
  const { t } = useTranslation(MAP_NS);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
      <div className="grid gap-2">
        <Heading level={2} size="label">
          {t('travel.linesLayer')}
        </Heading>
        <SegmentedControl
          fullWidth
          label={t('travel.routeLines')}
          onChange={(value) => routeLines.onChange(value as RouteLinesMode)}
          options={ROUTE_LINES_MODES.map((mode) => ({
            value: mode,
            label: t(`travel.routeLinesModes.${mode}`),
          }))}
          size="sm"
          value={routeLines.mode}
        />
      </div>
      <Switch
        checked={options.includeRail}
        label={t('map.includeRail')}
        onChange={(event) => onChange('includeRail', event.target.checked)}
      />
      <Switch
        checked={options.includeTransfers}
        label={t('map.includeTransfers')}
        onChange={(event) => onChange('includeTransfers', event.target.checked)}
      />
      <div
        aria-hidden={!options.includeTransfers}
        className={`grid transition-[grid-template-rows,opacity] duration-200 ${
          options.includeTransfers ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
        }`}
        inert={!options.includeTransfers}
      >
        <div className="overflow-hidden">
          <RangeField
            label={t('travel.minimumTransfer')}
            max={5}
            onChange={(value) => onChange('minimumTransfer', value)}
            value={options.minimumTransfer}
            valueLabel={t('travel.minutes', { value: options.minimumTransfer })}
          />
        </div>
      </div>
    </div>
  );
}

function TimingModeSettings({
  onChange,
  options,
  timing,
}: Pick<TravelOptionsPanelProps, 'onChange' | 'options' | 'timing'>) {
  const { t } = useTranslation(MAP_NS);
  const fallbackProviders =
    options.timingMode !== 'scheduled' && timing
      ? timing.providers
          .filter((item) => item.mode === 'scheduled')
          .map((item) => formatProviderName(item.provider))
      : [];

  return (
    <div className="grid gap-1.5">
      <Heading level={2} size="label">
        {t('travel.timingMode')}
      </Heading>
      <SegmentedControl
        fullWidth
        label={t('travel.timingMode')}
        onChange={(value) => onChange('timingMode', value as TimingMode)}
        options={TIMING_MODES.map((mode) => ({
          value: mode,
          label: t(`travel.timingModes.${mode}`),
        }))}
        size="sm"
        value={options.timingMode}
      />
      {fallbackProviders.length > 0 ? (
        <Paragraph className="text-xs" tone="muted">
          {t('travel.timingFallback', { providers: fallbackProviders.join(', ') })}
        </Paragraph>
      ) : null}
    </div>
  );
}

export function TravelOptionsPanel({
  onChange,
  options,
  availability,
  disabled,
  routeLines,
  timing,
}: TravelOptionsPanelProps) {
  const { t } = useTranslation(MAP_NS);
  const locale = useAppLocale();

  return (
    <div className="grid gap-3">
      <Disclosure
        bordered
        className="[&>summary]:min-h-0 [&>summary]:py-2 [&>.collapse-content]:px-4"
        summary={formatWhen(options.date, options.time, locale)}
      >
        <DateTimeSettings
          availability={availability}
          disabled={disabled}
          onChange={onChange}
          options={options}
        />
      </Disclosure>

      <div className="grid gap-2">
        <Heading level={2} size="label">
          {t('travel.title')}
        </Heading>
        <SegmentedControl
          fullWidth
          label={t('travel.journeyLimit')}
          onChange={(value) => onChange('journeyLimit', Number(value))}
          options={JOURNEY_LIMIT_PRESETS.map((minutes) => ({
            value: String(minutes),
            label: t('travel.minutes', { value: minutes }),
          }))}
          size="sm"
          value={String(options.journeyLimit)}
        />
      </div>

      {availability.observedTimingAvailable ? (
        <TimingModeSettings onChange={onChange} options={options} timing={timing} />
      ) : null}

      <div className="grid gap-2">
        <WalkSettings availability={availability} onChange={onChange} options={options} />
      </div>

      <LayerSettings onChange={onChange} options={options} routeLines={routeLines} />
    </div>
  );
}
