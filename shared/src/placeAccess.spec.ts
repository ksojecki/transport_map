import { describe, expect, it } from 'vitest';
import { accessByPlace, type Place, type PlaceBoundaries } from './placeAccess.ts';

const boundaries: PlaceBoundaries = { places: [], arcs: [] };

/** A rectangular place; longitudes are given from 18.0 degrees, latitudes from 54.0. */
function rectangle(name: string, kind: Place['kind'], west: number, east: number) {
  const [south, north, left, right] = [5_400_000, 5_410_000, 1_800_000, 1_800_000];
  const x0 = left + Math.round(west * 1e5);
  const x1 = right + Math.round(east * 1e5);
  const width = x1 - x0;
  const height = north - south;
  boundaries.arcs.push([south, x0, 0, width, height, 0, 0, -width, -height, 0]);
  boundaries.places.push({
    name,
    kind,
    bbox: [south, x0, north, x1],
    arcs: [boundaries.arcs.length - 1],
  });
}

rectangle('Wieś', 'gmina', 0, 0.1);
rectangle('Start', 'town', 0.1, 0.2);
rectangle('Łódź', 'town', 0.2, 0.3);
rectangle('Zet', 'town', 0.3, 0.4);
rectangle('Daleko', 'town', 0.6, 0.7);
rectangle('Inna wieś', 'gmina', 0.4, 0.5);

const at = (longitude: number) => ({ latitude: 54.05, longitude: 18 + longitude });
const reach = (longitude: number, radiusMeters = 500) => ({
  stop: at(longitude),
  circle: { radiusMeters },
});
const response = (
  start: number,
  destinations: ReturnType<typeof reach>[],
  originStops = [at(start)],
) => ({
  status: originStops.length > 0 ? 'ok' : 'no_origin_stops',
  originWalk: { center: at(start), radiusMeters: 300 },
  originStops,
  destinations,
});
const namesOf = (result: ReturnType<typeof accessByPlace>) => result.towns.map(({ name }) => name);

describe('accessByPlace', () => {
  it('puts the own town first and orders the others by km², then by Polish collation', () => {
    const result = accessByPlace(
      response(0.15, [reach(0.25), reach(0.35), reach(0.65, 1000)]),
      boundaries,
    );
    expect(result.own).toMatchObject({ name: 'Start', kind: 'town' });
    expect(result.own!.areaKm2).toBeCloseTo(Math.PI * 0.09, 1);
    expect(namesOf(result)).toEqual(['Daleko', 'Łódź', 'Zet']);
    expect(result.towns[0]!.areaKm2).toBeCloseTo(Math.PI, 1);
    expect(result.towns[0]!.share).toBeGreaterThan(0);
    expect(result.towns[0]!.share).toBeLessThan(1);
  });

  it('does not list a neighbour only touched by a walking circle', () => {
    const result = accessByPlace(response(0.15, [reach(0.199)]), boundaries);
    expect(namesOf(result)).toEqual([]);
  });

  it('counts only the part inside each place when reach crosses a boundary', () => {
    const result = accessByPlace(response(0.15, [reach(0.2, 1000)]), boundaries);
    const total = result.own!.areaKm2 + result.towns[0]!.areaKm2;
    expect(total).toBeCloseTo(Math.PI * 1.09, 0); // the second circle is the walk at the start
    expect(result.towns[0]!.areaKm2).toBeCloseTo(Math.PI / 2, 0);
  });

  it('shows only the own place with 0 km² when no stop is nearby', () => {
    const result = accessByPlace(response(0.15, [], []), boundaries);
    expect(result).toEqual({
      own: { name: 'Start', kind: 'town', areaKm2: 0, share: 0 },
      towns: [],
    });
  });

  it('starts in a village, never lists another gmina and follows the journey limit', () => {
    const long = accessByPlace(response(0.05, [reach(0.15), reach(0.45)]), boundaries);
    expect(long.own).toMatchObject({ name: 'Wieś', kind: 'gmina' });
    expect(namesOf(long)).toEqual(['Start']);
    expect(namesOf(accessByPlace(response(0.05, []), boundaries))).toEqual([]);
  });

  it('has no own place outside the voivodeship', () => {
    expect(accessByPlace(response(0.9, [reach(0.15)]), boundaries).own).toBeNull();
  });
});
