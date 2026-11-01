import type { ReactNode } from 'react';
import { Alert, type StatusPurpose } from '@ksojecki/platform-ui';

export type StatusTone = Extract<StatusPurpose, 'error' | 'info' | 'warning'>;

export function StatusAlert({
  children,
  tone = 'info',
}: {
  children: ReactNode;
  tone?: StatusTone;
}) {
  return (
    <Alert className="px-3 py-2 text-xs leading-5" purpose={tone} variant="soft">
      {children}
    </Alert>
  );
}
