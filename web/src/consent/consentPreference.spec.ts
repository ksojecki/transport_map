import { afterEach, describe, expect, it, vi } from 'vitest';
import { readStoredConsent, storeConsent } from './consentPreference';

const KEY = 'test-consent';

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('consentPreference', () => {
  it('reads a stored decision and treats missing, corrupt or unknown versions as undecided', () => {
    expect(readStoredConsent(KEY)).toBeNull();

    localStorage.setItem(KEY, '{not json');
    expect(readStoredConsent(KEY)).toBeNull();

    localStorage.setItem(KEY, JSON.stringify({ v: 2, rum: true, at: '2026-01-01T00:00:00.000Z' }));
    expect(readStoredConsent(KEY)).toBeNull();

    localStorage.setItem(KEY, JSON.stringify({ v: 1, rum: 'yes', at: '2026-01-01T00:00:00.000Z' }));
    expect(readStoredConsent(KEY)).toBeNull();

    localStorage.setItem(KEY, JSON.stringify({ v: 1, rum: true, at: '2026-01-01T00:00:00.000Z' }));
    expect(readStoredConsent(KEY)).toEqual({ v: 1, rum: true, at: '2026-01-01T00:00:00.000Z' });
  });

  it('stores the decision as versioned JSON with a timestamp', () => {
    storeConsent(KEY, false);
    const stored = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    expect(stored).toEqual({ v: 1, rum: false, at: expect.any(String) });
    expect(Number.isNaN(Date.parse(stored.at))).toBe(false);
    expect(readStoredConsent(KEY)?.rum).toBe(false);
  });

  it('survives throwing storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(readStoredConsent(KEY)).toBeNull();
    expect(() => {
      storeConsent(KEY, true);
    }).not.toThrow();
  });
});
