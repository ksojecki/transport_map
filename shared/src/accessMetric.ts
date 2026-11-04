import type { District } from './tricityDistricts.js';

type Circle = { latitude: number; longitude: number; radiusMeters: number };
type CoverageLike = {
  originWalk: { center: { latitude: number; longitude: number } };
  destinations: Array<{
    stop: { latitude: number; longitude: number };
    circle: { radiusMeters: number };
  }>;
};

const METERS_PER_DEGREE = 111_320;
const CELL = 100;
// Tricity box (Gdańsk, Sopot, Gdynia); reach outside it is not counted.
const BOX = { south: 54.29, north: 54.62, west: 18.38, east: 18.9 };
// shortcut: 100 m grid, includes bay water inside walking circles; refine with a land mask if needed.

const COS_LAT = Math.cos((((BOX.south + BOX.north) / 2) * Math.PI) / 180);
const METERS_PER_LON = METERS_PER_DEGREE * COS_LAT;
const WIDTH = Math.ceil(((BOX.east - BOX.west) * METERS_PER_LON) / CELL);
const HEIGHT = Math.ceil(((BOX.north - BOX.south) * METERS_PER_DEGREE) / CELL);

const range = (center: number, radius: number, limit: number) => ({
  from: Math.max(0, Math.floor(center - radius)),
  to: Math.min(limit - 1, Math.ceil(center + radius)),
});

function stamp(grid: Uint8Array, { latitude, longitude, radiusMeters }: Circle) {
  const cx = ((longitude - BOX.west) * METERS_PER_LON) / CELL;
  const cy = ((latitude - BOX.south) * METERS_PER_DEGREE) / CELL;
  const r = radiusMeters / CELL;
  const columns = range(cx, r, WIDTH);
  const rows = range(cy, r, HEIGHT);
  for (let y = rows.from; y <= rows.to; y++) {
    for (let x = columns.from; x <= columns.to; x++) {
      grid[y * WIDTH + x] |= Number((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r);
    }
  }
}

const inside = (circle: Circle, { latitude, longitude }: District) =>
  Math.hypot(
    (longitude - circle.longitude) * METERS_PER_LON,
    (latitude - circle.latitude) * METERS_PER_DEGREE,
  ) <= circle.radiusMeters;

/** Reachable km² inside the Tricity box and districts whose centre lies in a walking circle. */
export function accessFor(
  response: CoverageLike,
  walkMinutes: number,
  districts: readonly District[],
): { areaKm2: number; districtsReached: number } {
  // Same origin radius the map contours use (walk seconds at 1.2 m/s).
  const circles: Circle[] = [
    { ...response.originWalk.center, radiusMeters: walkMinutes * 60 * 1.2 },
    ...response.destinations.map(({ stop, circle }) => ({
      ...stop,
      radiusMeters: circle.radiusMeters,
    })),
  ];
  const grid = new Uint8Array(WIDTH * HEIGHT);
  circles.forEach((circle) => stamp(grid, circle));
  const cells = grid.reduce((sum, value) => sum + value, 0);
  const districtsReached = districts.filter((district) =>
    circles.some((circle) => inside(circle, district)),
  ).length;
  return { areaKm2: (cells * CELL * CELL) / 1e6, districtsReached };
}
