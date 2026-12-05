import { readFileSync } from 'node:fs';
import { loadTimetableStore } from '../routing/timetable-store/store.ts';

/** A settlement label is kept only if a served stop is this close (kilometres). */
export const REACH_KM = 2;

const CELL_DEGREES = 0.03;
const KM_PER_DEGREE = 111.2;

export type StopPoint = readonly [latitude: number, longitude: number];

export function readServedStops(timetablePath: string): StopPoint[] {
  const store = loadTimetableStore(readFileSync(timetablePath));
  return Array.from({ length: store.stopCount }, (_, index): StopPoint => {
    const { latitude, longitude } = store.stop(index);
    return [latitude, longitude];
  });
}

const cellOf = (value: number): number => Math.floor(value / CELL_DEGREES);

/** Returns a test for "is a stop within REACH_KM of this point", backed by a coarse grid. */
export function createStopReach(
  stops: readonly StopPoint[],
): (lat: number, lon: number) => boolean {
  const grid = new Map<string, StopPoint[]>();
  stops.forEach((stop) => {
    const key = `${cellOf(stop[0])}:${cellOf(stop[1])}`;
    grid.set(key, [...(grid.get(key) ?? []), stop]);
  });
  return (lat, lon) => {
    const kmPerLon = KM_PER_DEGREE * Math.cos((lat * Math.PI) / 180);
    return [-1, 0, 1].some((dLat) =>
      [-1, 0, 1].some((dLon) =>
        (grid.get(`${cellOf(lat) + dLat}:${cellOf(lon) + dLon}`) ?? []).some(
          ([stopLat, stopLon]) =>
            Math.hypot((stopLat - lat) * KM_PER_DEGREE, (stopLon - lon) * kmPerLon) <= REACH_KM,
        ),
      ),
    );
  };
}

/** Maps a position inside tile z/x/y (0-1 fractions, y down) to latitude and longitude. */
export function tilePointToLatLon(zoom: number, x: number, y: number, px: number, py: number) {
  const count = 2 ** zoom;
  return {
    lat: (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + py)) / count))) * 180) / Math.PI,
    lon: ((x + px) / count) * 360 - 180,
  };
}
