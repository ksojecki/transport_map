import { useEffect, useRef, useState } from 'react';

interface TravelTimePickerProps {
  id: string;
  value: string;
  max?: string;
  disabled?: boolean;
  label: string;
  selectHourLabel: string;
  selectMinuteLabel: string;
  changeHourLabel: string;
  onChange: (value: string) => void;
}

function HourChoices({
  maxHour,
  label,
  onSelect,
}: {
  maxHour: number;
  label: string;
  onSelect: (hour: number) => void;
}) {
  return (
    <fieldset
      aria-label={label}
      className="grid max-h-48 min-w-0 grid-cols-4 gap-1 overflow-y-auto border-0 p-0"
    >
      <legend className="col-span-4 mb-1 text-sm font-medium">{label}</legend>
      {Array.from({ length: maxHour + 1 }, (_, hour) => (
        <button className="btn btn-sm" key={hour} onClick={() => onSelect(hour)} type="button">
          {String(hour).padStart(2, '0')}
        </button>
      ))}
    </fieldset>
  );
}

function MinuteChoices({
  hour,
  maxHour,
  maxMinute,
  label,
  changeHourLabel,
  onChangeHour,
  onSelect,
}: {
  hour: number;
  maxHour: number;
  maxMinute: number;
  label: string;
  changeHourLabel: string;
  onChangeHour: () => void;
  onSelect: (value: string) => void;
}) {
  return (
    <fieldset aria-label={label} className="grid min-w-0 grid-cols-4 gap-1 border-0 p-0">
      <legend className="sr-only">{label}</legend>
      <div className="col-span-4 mb-1 flex items-center justify-between text-sm font-medium">
        <span aria-hidden="true">{label}</span>
        <button className="btn btn-ghost btn-xs" onClick={onChangeHour} type="button">
          {changeHourLabel}
        </button>
      </div>
      {Array.from({ length: 12 }, (_, index) => index * 5)
        .filter((minute) => hour < maxHour || minute <= maxMinute)
        .map((minute) => (
          <button
            className="btn btn-sm"
            key={minute}
            onClick={() =>
              onSelect(`${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`)
            }
            type="button"
          >
            {String(minute).padStart(2, '0')}
          </button>
        ))}
    </fieldset>
  );
}

export function TravelTimePicker({
  id,
  value,
  max = '23:59',
  disabled,
  label,
  selectHourLabel,
  selectMinuteLabel,
  changeHourLabel,
  onChange,
}: TravelTimePickerProps) {
  const [open, setOpen] = useState(false);
  const [draftHour, setDraftHour] = useState<number | null>(null);
  const container = useRef<HTMLDivElement>(null);
  const [maxHour, maxMinute] = max.split(':').map(Number);

  useEffect(() => {
    if (disabled) {
      // oxlint-disable-next-line react/set-state-in-effect -- Close the popup while the form is locked.
      setOpen(false);
    }
  }, [disabled]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!container.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    return () => document.removeEventListener('pointerdown', closeOnOutsideClick);
  }, [open]);

  return (
    <div
      className={`dropdown ${open ? 'dropdown-open' : ''}`}
      onKeyDown={(event) => event.key === 'Escape' && setOpen(false)}
      role="presentation"
      ref={container}
    >
      <button
        aria-expanded={open}
        aria-label={label}
        className="input input-sm w-32 justify-start"
        disabled={disabled}
        id={id}
        onClick={() => {
          setDraftHour(null);
          setOpen((current) => !current);
        }}
        type="button"
      >
        {value}
      </button>
      {open && !disabled && (
        <div className="dropdown-content z-10 mt-1 w-64 rounded-box bg-base-100 p-3 shadow-lg">
          {draftHour === null ? (
            <HourChoices label={selectHourLabel} maxHour={maxHour} onSelect={setDraftHour} />
          ) : (
            <MinuteChoices
              changeHourLabel={changeHourLabel}
              hour={draftHour}
              label={selectMinuteLabel}
              maxHour={maxHour}
              maxMinute={maxMinute}
              onChangeHour={() => setDraftHour(null)}
              onSelect={(time) => {
                onChange(time);
                setOpen(false);
              }}
            />
          )}
        </div>
      )}
    </div>
  );
}
