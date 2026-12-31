import { describe, expect, it } from 'vitest';
import { accessByPlace, placeContains } from './placeAccess.ts';
import { PLACE_BOUNDARIES } from './places.ts';

// Official (TERYT) units of województwo pomorskie, as published by GUS in the Local Data Bank:
// https://bdl.stat.gov.pl/api/v1/data/by-variable/72305?unit-parent-id=042200000000&unit-level=6&year=2025
// (retrieved 2026-12-30): 22 urban gminas, 80 rural and 21 urban-rural, so 43 towns.
const URBAN_GMINAS = [
  'Chojnice, Człuchów, Gdańsk, Gdynia, Hel, Kościerzyna, Krynica Morska, Kwidzyn, Lębork, Łeba',
  'Malbork, Pruszcz Gdański, Puck, Reda, Rumia, Skórcz, Słupsk, Sopot, Starogard Gdański, Tczew',
  'Ustka, Wejherowo',
]
  .join(', ')
  .split(', ');
const URBAN_RURAL_TOWNS = [
  'Brusy, Bytów, Czarna Woda, Czarne, Czersk, Debrzno, Dzierzgoń, Gniew, Jastarnia, Kartuzy',
  'Kępice, Kobylnica, Miastko, Nowy Dwór Gdański, Nowy Staw, Pelplin, Prabuty, Skarszewy, Sztum',
  'Władysławowo, Żukowo',
]
  .join(', ')
  .split(', ');

const { places, arcs } = PLACE_BOUNDARIES;
const placesAt = (latitude: number, longitude: number) =>
  places
    .filter((place) => placeContains(PLACE_BOUNDARIES, place, { latitude, longitude }))
    .map(({ name, kind }) => `${kind} ${name}`);

/** Reach of one walking circle in the place that contains its centre. */
function walkFrom(latitude: number, longitude: number, radiusMeters: number) {
  const center = { latitude, longitude };
  const response = {
    status: 'ok',
    originWalk: { center, radiusMeters },
    originStops: [],
    destinations: [],
  };

  return accessByPlace(response, PLACE_BOUNDARIES).own!;
}

describe('place boundaries', () => {
  it('covers 123 gminas', () => {
    const remainders = places.filter(({ kind }) => kind === 'gmina');
    expect(remainders).toHaveLength(80 + 21);
    expect(remainders.length + URBAN_GMINAS.length).toBe(123);
  });

  it('holds exactly the official towns', () => {
    const towns = places.filter(({ kind }) => kind === 'town').map(({ name }) => name);
    expect(towns).toHaveLength(43);
    expect(towns.toSorted()).toEqual([...URBAN_GMINAS, ...URBAN_RURAL_TOWNS].toSorted());
  });

  it('puts points in the right place', () => {
    expect(placesAt(54.4641, 17.0287)).toEqual(['town Słupsk']);
    // The rural gmina around the city was called Słupsk until it was renamed Redzikowo.
    expect(placesAt(54.51, 17.0)).toEqual(['gmina Redzikowo']);
    expect(placesAt(54.1706, 17.4919)).toEqual(['town Bytów']);
    expect(placesAt(54.1451, 17.4304)).toEqual(['gmina Bytów']); // Niezabyszewo
  });

  it('gives every point of the voivodeship exactly one place', () => {
    const uses = new Map<number, number>();
    places.flatMap((place) => place.arcs).forEach((arc) => uses.set(arc, (uses.get(arc) ?? 0) + 1));
    const outline = {
      name: 'voivodeship',
      kind: 'gmina',
      bbox: [-Infinity, -Infinity, Infinity, Infinity],
      arcs: arcs.map((_arc, index) => index).filter((index) => uses.get(index)! % 2 === 1),
    };
    const wrong: string[] = [];

    for (let latitude = 53.5; latitude < 54.85; latitude += 0.02) {
      for (let longitude = 16.7; longitude < 19.65; longitude += 0.02) {
        const inside = placeContains(PLACE_BOUNDARIES, outline, { latitude, longitude });
        const found = placesAt(latitude, longitude);

        if (found.length !== Number(inside)) {
          wrong.push(`${latitude.toFixed(2)},${longitude.toFixed(2)}: ${found.join(' + ')}`);
        }
      }
    }

    expect(wrong).toEqual([]);
    // About 10,000 points: 0.3 s alone, but over the default 5 s on a fully loaded machine.
  }, 30_000);

  it('counts no sea or lagoon', () => {
    expect(walkFrom(54.45, 18.75, 1000)).toMatchObject({ name: 'Gdańsk', areaKm2: 0 });
    expect(walkFrom(54.53, 18.62, 1000)).toMatchObject({ name: 'Gdynia', areaKm2: 0 });
    expect(walkFrom(54.36, 19.5, 1000)).toMatchObject({ name: 'Krynica Morska', areaKm2: 0 });
  });

  it('counts only the land part of a circle at a beach or in a port', () => {
    const full = Math.PI * 0.25;

    for (const [latitude, longitude] of [
      [54.412, 18.625], // Brzeźno beach, Gdańsk
      [54.533, 18.545], // port of Gdynia
    ]) {
      const { areaKm2 } = walkFrom(latitude!, longitude!, 500);
      expect(areaKm2).toBeGreaterThan(full * 0.2);
      expect(areaKm2).toBeLessThan(full * 0.8);
    }
  });

  // Gdańsk, Gdynia, Sopot, Hel: GUS, "Powierzchnia i ludność w przekroju terytorialnym w 2022 roku",
  // table 22 (as of 1 January 2022, before sea waters were added to the register):
  // https://stat.gov.pl/obszary-tematyczne/ludnosc/ludnosc/powierzchnia-i-ludnosc-w-przekroju-terytorialnym-w-2022-roku,7,19.html
  // The official figures hold port basins and river mouths, hence the tolerance of 8%.
  it.each([
    ['Gdańsk', 54.3561, 18.6466, 265.87],
    ['Gdynia', 54.5189, 18.5305, 135.2],
    ['Sopot', 54.4416, 18.5601, 17.36],
    ['Hel', 54.608, 18.8, 22.9],
  ])('gives %s its official land area', (name, latitude, longitude, official) => {
    const place = walkFrom(latitude, longitude, 80_000);
    expect(place.name).toBe(name);
    expect(Math.abs(place.areaKm2 / official - 1)).toBeLessThan(0.08);
  });

  it('leaves inland towns whole', () => {
    const inland = places.filter(({ name }) => ['Słupsk', 'Tczew', 'Bytów'].includes(name));
    expect(inland.filter(({ coast }) => coast)).toEqual([]);
    // Same GUS table: 2235 ha.
    expect(walkFrom(54.0924, 18.7779, 80_000).areaKm2).toBeCloseTo(22.35, 0);
  });
});
