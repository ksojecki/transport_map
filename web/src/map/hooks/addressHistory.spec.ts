import { beforeEach, describe, expect, it } from 'vitest';
import {
  ADDRESS_HISTORY_KEY,
  LEGACY_ADDRESS_KEY,
  readAddressHistory,
  saveAddress,
} from './addressHistory';

const a = { address: 'Ulica Ą 1', latitude: 54.1, longitude: 18.1 };
const b = { address: 'Ulica B 2', latitude: 54.2, longitude: 18.2 };

describe('address history', () => {
  beforeEach(() => localStorage.clear());

  it('drops invalid entries and tolerates corrupted storage', () => {
    localStorage.setItem(
      ADDRESS_HISTORY_KEY,
      JSON.stringify([
        a,
        { address: ' ', latitude: 1, longitude: 1 },
        { address: 'x', latitude: 99, longitude: 1 },
      ]),
    );
    expect(readAddressHistory()).toEqual([a]);

    localStorage.setItem(ADDRESS_HISTORY_KEY, '{not json');
    expect(readAddressHistory()).toEqual([]);
  });

  it('moves a re-saved address to the front without case-sensitive duplicates', () => {
    saveAddress(a);
    saveAddress(b);
    expect(
      saveAddress({ ...a, address: a.address.toLocaleUpperCase('pl-PL') }).map((p) => p.address),
    ).toEqual(['ULICA Ą 1', 'Ulica B 2']);
  });

  it('does not duplicate a legacy address that is already saved', () => {
    localStorage.setItem(ADDRESS_HISTORY_KEY, JSON.stringify([a]));
    localStorage.setItem(LEGACY_ADDRESS_KEY, JSON.stringify(a));
    expect(readAddressHistory()).toEqual([a]);
    expect(localStorage.getItem(LEGACY_ADDRESS_KEY)).toBeNull();
  });
});
