import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@ksojecki/platform-ui/feedback';
import { useConsentState } from './ConsentContext';

/** Keeps the content loaded but inert behind a translucent notice until the visitor has made a privacy choice. */
export function ConsentGate({ children }: { children: ReactNode }) {
  const { t } = useTranslation('privacy');
  const { choice } = useConsentState();
  const waiting = choice === 'undecided';

  return (
    <div className="relative h-full min-h-0">
      <div className="h-full min-h-0" inert={waiting} aria-hidden={waiting || undefined}>
        {children}
      </div>
      {waiting ? (
        <div className="absolute inset-0 z-[1100] grid place-items-center bg-base-100/60 p-4 pb-40 backdrop-blur-[2px]">
          <EmptyState className="bg-base-100" title={t('gate.title')}>
            {t('gate.body')}
          </EmptyState>
        </div>
      ) : null}
    </div>
  );
}
