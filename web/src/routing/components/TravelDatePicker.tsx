import { CalendarDate, CalendarMonth } from 'cally';
import { useState } from 'react';
import { useAppLocale } from '@ksojecki/platform-web-platform';

// Importing cally defines <calendar-date> and <calendar-month>; this export keeps the import in use.
export const calendarElements: Array<typeof CalendarDate | typeof CalendarMonth> = [
  CalendarDate,
  CalendarMonth,
];

function formatDate(value: string, locale: string) {
  const [year, month, day] = value.split('-').map(Number);
  if (!year || !month || !day) {
    return '—';
  }
  return new Date(year, month - 1, day).toLocaleDateString(locale);
}

interface DatePickerProps {
  id: string;
  min?: string;
  max?: string;
  disabled?: boolean;
  onChange: (value: string) => void;
  value: string;
}

export function DatePicker({ id, min, max, onChange, value, disabled }: DatePickerProps) {
  const locale = useAppLocale();
  const [open, setOpen] = useState(false);
  // Closing while disabled keeps the calendar from reopening when the control is enabled again.
  const [wasDisabled, setWasDisabled] = useState(disabled);
  if (disabled !== wasDisabled) {
    setWasDisabled(disabled);
    if (disabled) {
      setOpen(false);
    }
  }

  return (
    <div
      role="presentation"
      className={`dropdown ${open ? 'dropdown-open' : ''}`}
      onKeyDown={(event) => event.key === 'Escape' && setOpen(false)}
    >
      <button
        aria-expanded={open}
        className="input input-sm w-32 justify-start"
        disabled={disabled}
        id={id}
        onClick={() => setOpen((current) => !current)}
        type="button"
      >
        {formatDate(value, locale)}
      </button>
      {open && !disabled && (
        <div className="dropdown-content z-10 mt-1 rounded-box bg-base-100 shadow-lg">
          <calendar-date
            class="cally"
            locale={locale}
            ref={(element) => {
              if (min) {
                element?.setAttribute('min', min);
              }
              if (max) {
                element?.setAttribute('max', max);
              }
            }}
            onchange={(event) => {
              onChange(event.target.value);
              setOpen(false);
            }}
            value={value}
          >
            <svg
              aria-label="Previous"
              className="size-4 fill-current"
              slot="previous"
              viewBox="0 0 24 24"
            >
              <path d="M15.75 19.5 8.25 12l7.5-7.5" />
            </svg>
            <svg aria-label="Next" className="size-4 fill-current" slot="next" viewBox="0 0 24 24">
              <path d="m8.25 4.5 7.5 7.5-7.5 7.5" />
            </svg>
            <calendar-month />
          </calendar-date>
        </div>
      )}
    </div>
  );
}
