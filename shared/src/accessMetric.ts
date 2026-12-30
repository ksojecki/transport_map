import type { District } from './tricityDistricts.js';

export type Circle = { latitude: number; longitude: number; radiusMeters: number };
type CoverageLike = {
  originWalk: { center: { latitude: number; longitude: number }; radiusMeters: number };
  destinations: Array<{
    stop: { latitude: number; longitude: number };
    circle: { radiusMeters: number };
  }>;
};

export const METERS_PER_DEGREE = 111_320;
export const CELL = 100;
// Tricity box (Gdańsk, Sopot, Gdynia); reach outside it is not counted.
const BOX = { south: 54.29, north: 54.62, west: 18.38, east: 18.9 };
// shortcut: 100 m grid, includes bay water inside walking circles; refine with a land mask if needed.

export type Frame = {
  south: number;
  west: number;
  metersPerLon: number;
  width: number;
  height: number;
};

/** A grid of 100 m cells covering a box. */
export function frameFor({ south, west, north, east }: typeof BOX): Frame {
  const metersPerLon = METERS_PER_DEGREE * Math.cos((((south + north) / 2) * Math.PI) / 180);

  return {
    south,
    west,
    metersPerLon,
    width: Math.ceil(((east - west) * metersPerLon) / CELL),
    height: Math.ceil(((north - south) * METERS_PER_DEGREE) / CELL),
  };
}

const FRAME = frameFor(BOX);

const range = (center: number, radius: number, limit: number) => ({
  from: Math.max(0, Math.floor(center - radius)),
  to: Math.min(limit - 1, Math.ceil(center + radius)),
});

/** Marks the cells of a frame whose centre lies in the circle. */
export function stampCircle(
  grid: Uint8Array,
  { south, west, metersPerLon, width, height }: Frame,
  { latitude, longitude, radiusMeters }: Circle,
) {
  const cx = ((longitude - west) * metersPerLon) / CELL;
  const cy = ((latitude - south) * METERS_PER_DEGREE) / CELL;
  const r = radiusMeters / CELL;
  const columns = range(cx, r, width);
  const rows = range(cy, r, height);
  for (let y = rows.from; y <= rows.to; y++) {
    for (let x = columns.from; x <= columns.to; x++) {
      grid[y * width + x] |= Number((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r);
    }
  }
}

/** The walking circles of a result: around the start and around every destination. */
export function walkingCircles(response: CoverageLike): Circle[] {
  return [
    { ...response.originWalk.center, radiusMeters: response.originWalk.radiusMeters },
    ...response.destinations.map(({ stop, circle }) => ({
      ...stop,
      radiusMeters: circle.radiusMeters,
    })),
  ];
}

const inside = (circle: Circle, { latitude, longitude }: District) =>
  Math.hypot(
    (longitude - circle.longitude) * FRAME.metersPerLon,
    (latitude - circle.latitude) * METERS_PER_DEGREE,
  ) <= circle.radiusMeters;

/** Reachable km² inside the Tricity box and districts whose centre lies in a walking circle. */
export function accessFor(
  response: CoverageLike,
  districts: readonly District[],
): { areaKm2: number; districtsReached: number } {
  const circles = walkingCircles(response);
  const grid = new Uint8Array(FRAME.width * FRAME.height);
  circles.forEach((circle) => stampCircle(grid, FRAME, circle));
  const cells = grid.reduce((sum, value) => sum + value, 0);
  const districtsReached = districts.filter((district) =>
    circles.some((circle) => inside(circle, district)),
  ).length;
  return { areaKm2: (cells * CELL * CELL) / 1e6, districtsReached };
}
