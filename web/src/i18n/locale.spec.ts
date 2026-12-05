import { formatDate, normalizeAppLocale } from './locale';
import { readStoredLocale, resolveInitialLocale, storeLocale } from './languagePreference';

describe('locale', () => {
  afterEach(() => {
    localStorage.clear();
  });

  it('maps any Polish tag to pl and everything else to en', () => {
    expect(normalizeAppLocale('pl-PL')).toBe('pl');
    expect(normalizeAppLocale('de')).toBe('en');
    expect(normalizeAppLocale(undefined)).toBe('en');
  });

  it('formats a date-only string without shifting the day', () => {
    expect(formatDate('2026-12-05', 'pl')).toBe('05.12.2026');
    expect(formatDate('2026-12-05', 'en')).toBe('05/12/2026');
  });

  it('prefers a stored choice over the browser languages', () => {
    expect(resolveInitialLocale('lang', ['pl-PL'])).toBe('pl');
    storeLocale('lang', 'en');
    expect(readStoredLocale('lang')).toBe('en');
    expect(resolveInitialLocale('lang', ['pl-PL'])).toBe('en');
  });
});
