import type { ReactNode } from 'react';

export type StatusTone = 'error' | 'info' | 'warning';

const TONE_CLASS_NAMES: Record<StatusTone, string> = {
  error: 'alert-error',
  info: 'alert-info',
  warning: 'alert-warning',
};

export function StatusAlert({
  children,
  tone = 'info',
}: {
  children: ReactNode;
  tone?: StatusTone;
}) {
  return (
    <output
      aria-live="polite"
      className={`alert alert-soft ${TONE_CLASS_NAMES[tone]} px-3 py-2 text-xs leading-5`}
    >
      {children}
    </output>
  );
}
