import { useEffect, useState } from 'react';
import { readStoredConsent, storeConsent } from './consentPreference';

declare global {
  interface Window {
    /** Dynatrace RUM agent loaded in opt-in mode; it records nothing until `enable()`. */
    dtrum?: { enable(): void; disable(): void };
  }
}

export type ConsentChoice = 'undecided' | 'accepted' | 'rejected';

function enableOnLoad() {
  window.dtrum?.enable();
}

/** Runs `enable` now if the agent is loaded, otherwise once on window `load`. */
function enableWhenAgentReady(): () => void {
  if (window.dtrum) {
    window.dtrum.enable();
    return () => undefined;
  }
  if (document.readyState === 'complete') {
    return () => undefined;
  }
  window.addEventListener('load', enableOnLoad, { once: true });
  return () => {
    window.removeEventListener('load', enableOnLoad);
  };
}

/** Tracks the visitor's RUM consent under `storageKey` and drives the Dynatrace agent. */
export function useConsent(storageKey: string) {
  const [choice, setChoice] = useState<ConsentChoice>(() => {
    const stored = readStoredConsent(storageKey);
    if (stored === null) {
      return 'undecided';
    }
    return stored.rum ? 'accepted' : 'rejected';
  });

  useEffect(() => {
    if (readStoredConsent(storageKey)?.rum !== true) {
      return undefined;
    }
    return enableWhenAgentReady();
  }, [storageKey]);

  function accept() {
    storeConsent(storageKey, true);
    setChoice('accepted');
    enableWhenAgentReady();
  }

  // Rejecting after an earlier accept must also stop recording, so both end the same way.
  function withdraw() {
    storeConsent(storageKey, false);
    setChoice('rejected');
    window.dtrum?.disable();
  }

  const reject = withdraw;

  return { choice, accept, reject, withdraw };
}
