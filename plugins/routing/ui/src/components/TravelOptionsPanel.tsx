import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { FilterBar } from '@ksojecki/platform-ui';
import type { TravelOptions } from '../hooks/useTravelOptions';
import { ROUTING_NS } from '../i18n';
import { formatCount, walkMeters } from '../utils/journey';
import { useAppLocale } from '@ksojecki/platform-web-platform';
import { RangeField } from './TravelFields';
import { DatePicker } from './TravelDatePicker';
import { TravelTimePicker } from './TravelTimePicker';

export interface TravelOptionsPanelProps {
  onChange: <K extends keyof TravelOptions>(key: K, value: TravelOptions[K]) => void;
  options: TravelOptions;
  availability: { start: string | null; end: string | null };
  disabled?: boolean;
}

function WalkSettings({ onChange, options }: TravelOptionsPanelProps) {
  const { t } = useTranslation(ROUTING_NS);
  const locale = useAppLocale();
  const minutes = (value: number) => t('travel.minutes', { value });

  return (
    <>
      <RangeField
        help={`${t('travel.walkHint')} ${t('travel.hint')}`}
        label={t('travel.walk')}
        max={15}
        onChange={(value) => onChange('walkMinutes', value)}
        value={options.walkMinutes}
        valueLabel={t('travel.walkValue', {
          minutes: options.walkMinutes,
          meters: formatCount(walkMeters(options.walkMinutes), locale),
        })}
      />
      <RangeField
        label={t('travel.minimumTransfer')}
        max={5}
        onChange={(value) => onChange('minimumTransfer', value)}
        value={options.minimumTransfer}
        valueLabel={minutes(options.minimumTransfer)}
      />
    </>
  );
}

function DateTimeSettings({ onChange, options, availability, disabled }: TravelOptionsPanelProps) {
  const { t } = useTranslation(ROUTING_NS);
  const dateId = useId();
  const timeId = useId();
  const lastDay = options.date === availability.end;

  return (
    <>
      <FilterBar>
        <div className="flex flex-col gap-1 text-sm">
          <label htmlFor={dateId}>{t('travel.date')}</label>
          <DatePicker
            id={dateId}
            min={availability.start ?? undefined}
            max={availability.end ?? undefined}
            disabled={disabled}
            onChange={(value) => onChange('date', value)}
            value={options.date}
          />
        </div>
        <div className="flex flex-col gap-1 text-sm">
          <label htmlFor={timeId}>{t('travel.time')}</label>
          <TravelTimePicker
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
      </FilterBar>
    </>
  );
}

export function TravelOptionsPanel({
  onChange,
  options,
  availability,
  disabled,
}: TravelOptionsPanelProps) {
  const { t } = useTranslation(ROUTING_NS);

  return (
    <fieldset className="grid gap-3" disabled={disabled}>
      <RangeField
        help={t('travel.hint')}
        label={t('travel.journeyLimit')}
        max={90}
        onChange={(value) => onChange('journeyLimit', value)}
        step={10}
        value={options.journeyLimit}
        valueLabel={t('travel.minutes', { value: options.journeyLimit })}
      />

      <DateTimeSettings
        availability={availability}
        disabled={disabled}
        onChange={onChange}
        options={options}
      />
      <WalkSettings availability={availability} onChange={onChange} options={options} />
      <label className="flex items-center gap-2 text-sm">
        <input
          checked={options.includeRail}
          className="checkbox checkbox-primary checkbox-sm"
          onChange={(event) => onChange('includeRail', event.target.checked)}
          type="checkbox"
        />
        {t('map.includeRail')}
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input
          checked={options.includeTransfers}
          className="checkbox checkbox-primary checkbox-sm"
          onChange={(event) => onChange('includeTransfers', event.target.checked)}
          type="checkbox"
        />
        {t('map.includeTransfers')}
      </label>
    </fieldset>
  );
}
