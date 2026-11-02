export type Place = { name: string; latitude: number; longitude: number };

const CELL_DEGREES = 0.05;
const MAX_RING = 6;

const cellKey = (row: number, column: number) => `${row}:${column}`;
const cellOf = (latitude: number, longitude: number) => [
  Math.floor(latitude / CELL_DEGREES),
  Math.floor(longitude / CELL_DEGREES),
];

function buildGrid(places: Place[]): Map<string, Place[]> {
  const grid = new Map<string, Place[]>();
  for (const place of places) {
    const key = cellKey(...(cellOf(place.latitude, place.longitude) as [number, number]));
    grid.set(key, [...(grid.get(key) ?? []), place]);
  }
  return grid;
}

/** Keys of the cells exactly `ring` steps away from the centre cell. */
function ringKeys(row: number, column: number, ring: number): string[] {
  const keys: string[] = [];
  for (let dr = -ring; dr <= ring; dr += 1) {
    for (let dc = -ring; dc <= ring; dc += 1) {
      if (Math.max(Math.abs(dr), Math.abs(dc)) === ring) {
        keys.push(cellKey(row + dr, column + dc));
      }
    }
  }
  return keys;
}

function closest(candidates: Place[], latitude: number, longitude: number): Place | undefined {
  const squared = (place: Place) =>
    (place.latitude - latitude) ** 2 +
    ((place.longitude - longitude) * Math.cos((latitude * Math.PI) / 180)) ** 2;
  return candidates.reduce<Place | undefined>(
    (best, place) => (!best || squared(place) < squared(best) ? place : best),
    undefined,
  );
}

/** Nearest town, village or city by growing ring search; returns '' when none is close. */
export function createNearestPlace(places: Place[]) {
  const grid = buildGrid(places);
  return (latitude: number, longitude: number): string => {
    const [row, column] = cellOf(latitude, longitude) as [number, number];
    for (let ring = 0; ring <= MAX_RING; ring += 1) {
      const found = closest(
        ringKeys(row, column, ring).flatMap((key) => grid.get(key) ?? []),
        latitude,
        longitude,
      );
      if (found) {
        return found.name;
      }
    }
    return '';
  };
}
