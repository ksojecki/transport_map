import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Range } from '@ksojecki/platform-ui/forms';
import { Dropdown } from '@ksojecki/platform-ui/navigation';
import { MAP_NS } from '../i18n';

function HelpButton({ text }: { text: string }) {
  const { t } = useTranslation(MAP_NS);

  return (
    <Dropdown
      align="end"
      contentClassName="w-64 text-xs"
      trigger="?"
      triggerClassName="rounded-full"
      triggerLabel={t('travel.help')}
      triggerSize="xs"
      triggerSquare
      triggerTone="default"
    >
      {text}
    </Dropdown>
  );
}

interface RangeFieldProps {
  disabled?: boolean;
  label: string;
  help?: string;
  hint?: string;
  max: number;
  min?: number;
  onChange: (value: number) => void;
  step?: number;
  value: number;
  valueLabel: string;
}

export function RangeField({
  disabled,
  help,
  hint,
  label,
  max,
  min = 0,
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
        <span className="min-w-0">{label}</span>
        <span className="flex shrink-0 items-center gap-1">
          <output className="whitespace-nowrap tabular-nums text-base-content/70">
            {valueLabel}
          </output>
          {help ? <HelpButton text={help} /> : null}
        </span>
      </span>
      <Range
        disabled={disabled}
        label={label}
        max={max}
        min={min}
        onChange={(next) => {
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
        size="xs"
        step={step}
        value={draft}
      />
      {hint ? <span className="text-xs text-base-content/70">{hint}</span> : null}
    </div>
  );
}
