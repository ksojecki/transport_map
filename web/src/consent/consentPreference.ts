export interface StoredConsent {
  v: 1;
  rum: boolean;
  at: string;
}

function isStoredConsent(value: unknown): value is StoredConsent {
  return (
    typeof value === 'object' &&
    value !== null &&
    'v' in value &&
    value.v === 1 &&
    'rum' in value &&
    typeof value.rum === 'boolean' &&
    'at' in value &&
    typeof value.at === 'string'
  );
}

/** Returns the stored decision; missing, corrupt or unknown-version storage means `null` (undecided). */
export function readStoredConsent(storageKey: string): StoredConsent | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
    return isStoredConsent(value) ? value : null;
  } catch {
    return null;
  }
}

/** Persists the decision with its timestamp; the choice still applies for the current session if storage fails. */
export function storeConsent(storageKey: string, rum: boolean): void {
  try {
    const record: StoredConsent = { v: 1, rum, at: new Date().toISOString() };
    localStorage.setItem(storageKey, JSON.stringify(record));
  } catch {
    // The choice still applies for the current session.
  }
}
