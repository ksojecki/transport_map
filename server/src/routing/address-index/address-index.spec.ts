import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { foldAddressText } from './address-fold.ts';
import type { AddressEntry } from './address-entry.ts';
import { openAddressIndex, type AddressIndex } from './address-index-read.ts';
import { writeAddressIndex } from './address-index-write.ts';

const entry = (
  kind: AddressEntry['kind'],
  street: string,
  housenumber: string,
  city: string,
  latitude = 54.35,
): AddressEntry => ({ kind, street, housenumber, city, latitude, longitude: 18.65 });

const fixtureEntries: AddressEntry[] = [
  entry('address', 'Długa', '5', 'Gdańsk', 54.351),
  entry('address', 'Długa', '5', 'Sopot', 54.441),
  entry('address', 'Długa', '50', 'Gdańsk', 54.352),
  entry('street', 'Długa', '', 'Gdańsk'),
  entry('address', 'Żabi Kruk', '2', 'Gdańsk'),
  entry('street', 'Łąkowa', '', 'Gdynia'),
  entry('place', 'Gdańsk', '', ''),
];

let directory: string;
let index: AddressIndex;

beforeAll(() => {
  directory = mkdtempSync(join(tmpdir(), 'address-index-'));
  const path = join(directory, 'address-index.sqlite');
  writeAddressIndex(path, fixtureEntries, 'test');
  index = openAddressIndex(path)!;
});

afterAll(() => {
  index.close();
  rmSync(directory, { recursive: true, force: true });
});

const addresses = (query: string) => index.search(query).map((match) => match.address);

describe('address index', () => {
  it('folds Polish diacritics, including ł', () => {
    expect(foldAddressText('Żabi Kruk, Łódź Długa')).toBe('zabi kruk, lodz dluga');
    expect(addresses('dluga 5 gdansk')[0]).toBe('Długa 5, Gdańsk');
    expect(addresses('ZABI kruk')).toEqual(['Żabi Kruk 2, Gdańsk']);
    expect(addresses('Łąkowa')).toEqual(['Łąkowa, Gdynia']);
    expect(addresses('lakowa')).toEqual(['Łąkowa, Gdynia']);
  });

  it('matches the last token as a prefix and earlier tokens exactly', () => {
    expect(addresses('dlu')).toContain('Długa, Gdańsk');
    expect(addresses('dluga 5 gda')[0]).toBe('Długa 5, Gdańsk');
    expect(addresses('zzz 5')).toEqual([]);
    expect(addresses('gdan')).toContain('Gdańsk');
  });

  it('ranks street + house number + city first', () => {
    // The exact number outranks a longer number that merely starts with it.
    const byNumber = addresses('dluga 5');
    expect(new Set(byNumber.slice(0, 2))).toEqual(new Set(['Długa 5, Gdańsk', 'Długa 5, Sopot']));
    expect(byNumber[2]).toBe('Długa 50, Gdańsk');
    expect(addresses('dluga 5 sopot')).toEqual(['Długa 5, Sopot']);
    // Without a number, exact addresses still precede the bare street and the city entry.
    expect(addresses('dluga gdansk')).toEqual([
      'Długa 5, Gdańsk',
      'Długa 50, Gdańsk',
      'Długa, Gdańsk',
    ]);
  });

  it('falls back to the street when the house number is not in the index', () => {
    expect(addresses('dluga 7 gdansk')).toEqual(['Długa, Gdańsk']);
  });

  it('returns the stored coordinates in the response shape', () => {
    expect(index.search('dluga 5 gdansk')[0]).toEqual({
      address: 'Długa 5, Gdańsk',
      latitude: 54.351,
      longitude: 18.65,
    });
  });

  it('returns nothing for unknown, empty or punctuation-only queries', () => {
    expect(addresses('zzzz')).toEqual([]);
    expect(addresses('   ')).toEqual([]);
    expect(addresses('"*(')).toEqual([]);
  });

  it('is unusable when the file is missing', () => {
    expect(openAddressIndex(join(directory, 'missing.sqlite'))).toBeUndefined();
  });
});
