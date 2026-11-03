import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { TARGET_REGION_BOUNDS } from '@ksojecki/transport-heat-map-shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { formatAddress, type AddressEntry } from './address-entry.ts';
import { extractAddressEntries } from './osm-extract.ts';
import { buildSyntheticPbf } from './synthetic-pbf.test-utils.ts';

let directory: string;
let entries: AddressEntry[];
const addresses = () => entries.map(formatAddress);

beforeAll(async () => {
  directory = mkdtempSync(join(tmpdir(), 'osm-extract-'));
  const bytes = await buildSyntheticPbf({
    denseNodes: [
      {
        id: 1,
        lat: 54.35,
        lon: 18.65,
        tags: { 'addr:street': 'Długa', 'addr:housenumber': '5', 'addr:city': 'Gdańsk' },
      },
      { id: 2, lat: 54.352, lon: 18.646, tags: { name: 'Gdańsk', place: 'city' } },
      {
        id: 3,
        lat: 52.23,
        lon: 21.01,
        tags: { 'addr:street': 'Długa', 'addr:housenumber': '5', 'addr:city': 'Warszawa' },
      },
      { id: 10, lat: 54.36, lon: 18.6 },
      { id: 11, lat: 54.361, lon: 18.601 },
      { id: 12, lat: 54.362, lon: 18.602 },
      { id: 20, lat: 54.351, lon: 18.655 },
      { id: 30, lat: 52.2, lon: 21 },
      { id: 31, lat: 52.201, lon: 21.001 },
      { id: 40, lat: 54.3, lon: 18.55 },
      {
        id: 41,
        lat: 54.3003,
        lon: 18.5503,
        tags: { 'addr:street': 'Graniczna', 'addr:housenumber': '1', 'addr:city': 'Miasto' },
      },
      { id: 42, lat: 54.3005, lon: 18.55, tags: { name: 'Wioska', place: 'village' } },
    ],
    plainNodes: [
      { id: 100, lat: 54.25, lon: 18.5, tags: { name: 'Kolbudy', place: 'village' } },
      {
        id: 101,
        lat: 54.251,
        lon: 18.501,
        tags: { 'addr:street': 'Prosta', 'addr:housenumber': '3' },
      },
      { id: 102, lat: 54.3, lon: 18.7, tags: { name: 'Hidden', place: 'neighbourhood' } },
    ],
    ways: [
      { id: 1000, refs: [10, 11, 12], tags: { highway: 'residential', name: 'Świętojańska' } },
      { id: 1001, refs: [20, 20], tags: { 'addr:street': 'Długa', 'addr:housenumber': '7' } },
      { id: 1002, refs: [30, 31], tags: { highway: 'residential', name: 'Poza regionem' } },
      { id: 1004, refs: [40, 40], tags: { highway: 'residential', name: 'Graniczna' } },
      { id: 1003, refs: [10, 11], tags: { highway: 'footway', name: 'Ścieżka' } },
    ],
  });
  const path = join(directory, 'tiny.osm.pbf');
  writeFileSync(path, bytes);
  entries = await extractAddressEntries(path, TARGET_REGION_BOUNDS);
});

afterAll(() => rmSync(directory, { recursive: true, force: true }));

describe('extractAddressEntries', () => {
  it('reads dense and plain address nodes and address ways', () => {
    expect(addresses()).toContain('Długa 5, Gdańsk');
    expect(addresses()).toContain('Długa 7, Gdańsk');
    expect(addresses()).toContain('Prosta 3, Kolbudy');
  });

  it('keeps named streets and the four place types, but skips footways and neighbourhoods', () => {
    expect(addresses()).toContain('Świętojańska, Gdańsk');
    expect(addresses()).toContain('Gdańsk');
    expect(addresses()).toContain('Kolbudy');
    expect(addresses()).not.toContain('Ścieżka, Gdańsk');
    expect(addresses()).not.toContain('Hidden');
  });

  it('gives a street the city of the addresses beside it, not of the nearest village node', () => {
    expect(addresses()).toContain('Graniczna, Miasto');
    expect(addresses()).not.toContain('Graniczna, Wioska');
  });

  it('drops anything outside the region bounds', () => {
    expect(addresses().join('|')).not.toMatch(/Warszawa|Poza regionem/);
    for (const entry of entries) {
      expect(entry.latitude).toBeGreaterThanOrEqual(TARGET_REGION_BOUNDS.south);
      expect(entry.latitude).toBeLessThanOrEqual(TARGET_REGION_BOUNDS.north);
      expect(entry.longitude).toBeGreaterThanOrEqual(TARGET_REGION_BOUNDS.west);
      expect(entry.longitude).toBeLessThanOrEqual(TARGET_REGION_BOUNDS.east);
    }
  });

  it('decodes coordinates from the delta encoding', () => {
    const dluga = entries.find((entry) => formatAddress(entry) === 'Długa 5, Gdańsk');
    expect(dluga?.latitude).toBeCloseTo(54.35, 6);
    expect(dluga?.longitude).toBeCloseTo(18.65, 6);
    const street = entries.find((entry) => entry.street === 'Świętojańska');
    expect(street?.latitude).toBeCloseTo(54.361, 6);
  });
});
