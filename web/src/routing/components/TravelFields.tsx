import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ROUTING_NS } from '../i18n';

function HelpButton({ text }: { text: string }) {
  const { t } = useTranslation(ROUTING_NS);

  return (
    <details className="dropdown dropdown-end">
      <summary
        aria-label={t('travel.help')}
        className="btn btn-circle btn-ghost btn-xs"
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.currentTarget.parentElement?.removeAttribute('open');
          }
        }}
      >
        ?
      </summary>
      <div className="dropdown-content z-10 mt-1 w-64 rounded-box bg-base-100 p-3 text-xs shadow-lg">
        {text}
      </div>
    </details>
  );
}

interface RangeFieldProps {
  disabled?: boolean;
  label: string;
  help?: string;
  max: number;
  onChange: (value: number) => void;
  step?: number;
  value: number;
  valueLabel: string;
}

export function RangeField({
  disabled,
  help,
  label,
  max,
  onChange,
  step = 1,
  value,
  valueLabel,
}: RangeFieldProps) {
  // While a pointer drags the thumb, show the draft and commit only on release.
  const [draft, setDraft] = useState(value);
  const dragging = useRef(false);
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setDraft(value);
  }
  const commit = () => {
    dragging.current = false;
    if (draft !== value) {
      onChange(draft);
    }
  };

  return (
    <div className="flex flex-col gap-1 text-sm">
      <span className="flex items-center justify-between gap-2">
        <span>{label}</span>
        <span className="flex items-center gap-1">
          <output className="tabular-nums text-base-content/70">{valueLabel}</output>
          {help ? <HelpButton text={help} /> : null}
        </span>
      </span>
      <input
        aria-label={label}
        className="range range-primary range-xs w-full"
        disabled={disabled}
        max={max}
        min={0}
        onChange={(event) => {
          const next = Number(event.target.value);
          setDraft(next);
          if (!dragging.current) {
            onChange(next);
          }
        }}
        onPointerCancel={commit}
        onPointerDown={() => {
          dragging.current = true;
        }}
        onPointerUp={commit}
        step={step}
        type="range"
        value={draft}
      />
    </div>
  );
}

interface ChoiceGroupProps<T extends string> {
  choices: readonly T[];
  help?: string;
  label: string;
  name: string;
  onChange: (value: T) => void;
  optionLabel: (value: T) => string;
  value: T;
}

export function ChoiceGroup<T extends string>({
  choices,
  help,
  label,
  name,
  onChange,
  optionLabel,
  value,
}: ChoiceGroupProps<T>) {
  return (
    <fieldset className="flex flex-col gap-1 text-sm">
      <legend className="mb-1 flex w-full items-center justify-between">
        {label}
        {help ? <HelpButton text={help} /> : null}
      </legend>
      <div className="join w-full">
        {choices.map((choice) => (
          <input
            aria-label={optionLabel(choice)}
            checked={choice === value}
            className="btn btn-sm join-item flex-1"
            key={choice}
            name={name}
            onChange={() => onChange(choice)}
            type="radio"
            value={optionLabel(choice)}
          />
        ))}
      </div>
    </fieldset>
  );
}
