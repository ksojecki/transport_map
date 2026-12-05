import { normalizeAppLocale, type AppLocale } from './locale';

function isAppLocale(value: string | null): value is AppLocale {
  return value === 'en' || value === 'pl';
}

/** Returns the locale the user chose explicitly, or `null` when none is stored. */
export function readStoredLocale(storageKey: string): AppLocale | null {
  try {
    const value = localStorage.getItem(storageKey);
    return isAppLocale(value) ? value : null;
  } catch {
    return null;
  }
}

export function storeLocale(storageKey: string, locale: AppLocale): void {
  try {
    localStorage.setItem(storageKey, locale);
  } catch {
    // The choice still applies for the current session.
  }
}

/**
 * Resolves the startup locale: an explicit stored choice wins, then the first
 * browser language (`pl*` maps to Polish), then English.
 */
export function resolveInitialLocale(
  storageKey: string,
  languages: readonly string[] = typeof navigator === 'undefined' ? [] : navigator.languages,
): AppLocale {
  return readStoredLocale(storageKey) ?? normalizeAppLocale(languages[0]);
}
