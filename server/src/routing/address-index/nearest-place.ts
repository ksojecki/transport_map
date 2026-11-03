export type Place = { name: string; latitude: number; longitude: number };

type Options = { cellDegrees?: number; maxRing?: number };

const cellKey = (row: number, column: number) => `${row}:${column}`;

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

/**
 * Nearest named point by growing ring search; returns '' when none lies within `maxRing` cells of
 * `cellDegrees`. The defaults suit towns and villages; a small cell and ring suit dense points.
 */
export function createNearestPlace(places: Place[], options: Options = {}) {
  const { cellDegrees = 0.05, maxRing = 6 } = options;
  const cellOf = (latitude: number, longitude: number): [number, number] => [
    Math.floor(latitude / cellDegrees),
    Math.floor(longitude / cellDegrees),
  ];
  const grid = new Map<string, Place[]>();
  for (const place of places) {
    const key = cellKey(...cellOf(place.latitude, place.longitude));
    const cell = grid.get(key);
    if (cell) {
      cell.push(place);
    } else {
      grid.set(key, [place]);
    }
  }
  return (latitude: number, longitude: number): string => {
    const [row, column] = cellOf(latitude, longitude);
    for (let ring = 0; ring <= maxRing; ring += 1) {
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
