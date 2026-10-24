import { beforeEach, describe, expect, it } from 'vitest';
import {
  routeColor,
  routeLineWeight,
  STOP_MARKER_MIN_ZOOM,
  stopColor,
  stopScale,
} from './routeColor';
import {
  ADDRESS_HISTORY_KEY,
  LEGACY_ADDRESS_KEY,
  readAddressHistory,
  saveAddress,
} from './addressHistory';
import { journeyColor } from './journey';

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

describe('journeyColor', () => {
  it('runs from green through yellow to red and clamps beyond', () => {
    expect(journeyColor(0)).toBe('#16a34a');
    expect(journeyColor(45 * 60)).toBe('#eab308');
    expect(journeyColor(90 * 60)).toBe('#dc2626');
    expect(journeyColor(500 * 60)).toBe('#dc2626');
    expect(journeyColor(-5)).toBe('#16a34a');
  });
});

describe('routeColor', () => {
  it('maps standard and extended GTFS route types to transport colors', () => {
    expect(routeColor(1)).toBe('#eab308');
    expect(routeColor(2)).toBe('#eab308');
    expect(routeColor(109)).toBe('#eab308');
    expect(routeColor(400)).toBe('#eab308');
    expect(routeColor(0)).toBe('#dc2626');
    expect(routeColor(900)).toBe('#dc2626');
    expect(routeColor(3)).toBe('#2563eb');
    expect(routeColor(700)).toBe('#2563eb');
    expect(routeColor(11)).toBe('#16a34a');
    expect(routeColor(800)).toBe('#16a34a');
  });

  it('uses a neutral color for missing or unsupported types', () => {
    expect(routeColor(null)).toBe('#6b7280');
    expect(routeColor(999)).toBe('#6b7280');
  });
});

describe('routeLineWeight', () => {
  it('thins progressively when zooming out and clamps at 1..3', () => {
    expect([16, 14, 13, 12, 11, 10, 8].map(routeLineWeight)).toEqual([3, 3, 3, 3, 2, 1, 1]);
  });
});

describe('stopScale', () => {
  it('makes the marker diameter twice the route line weight at every zoom', () => {
    for (const [radius, outline] of [
      [5, 7],
      [7, 3],
    ] as const) {
      for (const zoom of [10, 12, 13, 14, 16]) {
        const scale = stopScale(zoom, radius, outline);
        expect((2 * radius + outline) * scale).toBeCloseTo(2 * routeLineWeight(zoom));
      }
    }
  });

  it('hides markers below zoom 12', () => {
    expect(STOP_MARKER_MIN_ZOOM).toBe(12);
  });
});

describe('stopColor', () => {
  it('uses the highest supported mode: bus, trolleybus, tram', () => {
    expect(stopColor([3, 3])).toBe(routeColor(3));
    expect(stopColor([3, 2])).toBe(routeColor(3));
    expect(stopColor([2, 0, 11, 3])).toBe(routeColor(0));
    expect(stopColor([3, 11])).toBe(routeColor(11));
    expect(stopColor([3, 0])).toBe(routeColor(0));
  });
});
