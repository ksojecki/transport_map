import { createContext, useContext, type ReactNode } from 'react';
import { useConsent } from '@ksojecki/platform-web-platform';
import { projectConfig } from '../projectConfig';

type ConsentState = ReturnType<typeof useConsent>;

const ConsentContext = createContext<ConsentState | null>(null);

/** Shares one consent state between the banner and the routes that wait for a decision. */
export function ConsentProvider({ children }: { children: ReactNode }) {
  const consent = useConsent(projectConfig.consentStorageKey);
  return <ConsentContext.Provider value={consent}>{children}</ConsentContext.Provider>;
}

export function useConsentState(): ConsentState {
  const consent = useContext(ConsentContext);
  if (consent === null) {
    throw new Error('useConsentState must be used inside ConsentProvider');
  }
  return consent;
}
