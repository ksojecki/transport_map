import { describe, expect, it } from 'vitest';
import { MAP_BOUNDS, TARGET_REGION_BOUNDS } from './region.js';

type Place = { name: string; latitude: number; longitude: number };

// Towns across the voivodeship, from the Baltic coast to the Chojnice and Człuchów south-west.
const pomeranianPlaces: Place[] = [
  { name: 'Słupsk', latitude: 54.464, longitude: 17.028 },
  { name: 'Ustka', latitude: 54.581, longitude: 16.861 },
  { name: 'Miastko', latitude: 54.012, longitude: 17.001 },
  { name: 'Chojnice', latitude: 53.696, longitude: 17.557 },
  { name: 'Człuchów', latitude: 53.67, longitude: 17.37 },
  { name: 'Kwidzyn', latitude: 53.733, longitude: 18.93 },
  { name: 'Krynica Morska', latitude: 54.36, longitude: 19.43 },
];

function within(
  place: Place,
  bounds: { south: number; west: number; north: number; east: number },
): boolean {
  return (
    place.latitude >= bounds.south &&
    place.latitude <= bounds.north &&
    place.longitude >= bounds.west &&
    place.longitude <= bounds.east
  );
}

describe('region bounds', () => {
  it('contains the Pomeranian towns in both the target region and the map', () => {
    const outsideTarget = pomeranianPlaces
      .filter((place) => !within(place, TARGET_REGION_BOUNDS))
      .map((place) => place.name);
    const outsideMap = pomeranianPlaces
      .filter((place) => !within(place, MAP_BOUNDS))
      .map((place) => place.name);
    expect(outsideTarget).toEqual([]);
    expect(outsideMap).toEqual([]);
  });
});
