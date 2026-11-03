import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { DatePicker, SegmentedControl, Switch, TimePicker } from '@ksojecki/platform-ui/forms';
import { Disclosure } from '@ksojecki/platform-ui/layout';
import { Heading } from '@ksojecki/platform-ui/typography';
import type { TravelOptions } from '../hooks/useTravelOptions';
import { MAP_NS } from '../i18n';
import { formatCount, walkMeters } from '../journey';
import { formatDate, useAppLocale } from '@ksojecki/platform-web-platform';
import { RangeField } from './TravelFields';

const JOURNEY_LIMIT_PRESETS = [20, 30, 60, 90];

export interface TravelOptionsPanelProps {
  onChange: <K extends keyof TravelOptions>(key: K, value: TravelOptions[K]) => void;
  options: TravelOptions;
  availability: { start: string | null; end: string | null };
  disabled?: boolean;
}

function WalkSettings({ onChange, options }: TravelOptionsPanelProps) {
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

function DateTimeSettings({ onChange, options, availability, disabled }: TravelOptionsPanelProps) {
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

function AdvancedSettings({ onChange, options, availability }: TravelOptionsPanelProps) {
  const { t } = useTranslation(MAP_NS);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
      <WalkSettings availability={availability} onChange={onChange} options={options} />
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

export function TravelOptionsPanel({
  onChange,
  options,
  availability,
  disabled,
}: TravelOptionsPanelProps) {
  const { t } = useTranslation(MAP_NS);
  const locale = useAppLocale();

  return (
    <div className="grid gap-3">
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

      <div className="grid gap-2">
        <Heading level={2} size="label">
          {t('travel.when')}
        </Heading>
        <Disclosure bordered summary={`${formatDate(options.date, locale)} · ${options.time}`}>
          <DateTimeSettings
            availability={availability}
            disabled={disabled}
            onChange={onChange}
            options={options}
          />
        </Disclosure>
      </div>

      <div className="grid gap-2">
        <Heading level={2} size="label">
          {t('travel.advanced')}
        </Heading>
        <Disclosure bordered summary={t('travel.advancedSummary')}>
          <AdvancedSettings availability={availability} onChange={onChange} options={options} />
        </Disclosure>
      </div>
    </div>
  );
}
