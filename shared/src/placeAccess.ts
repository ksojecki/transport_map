import {
  CELL,
  frameFor,
  METERS_PER_DEGREE,
  stampCircle,
  walkingCircles,
  type Circle,
  type Frame,
} from './accessMetric.js';

/** Integers in the boundary data are 1e-5 degrees. */
const SCALE = 1e5;

type Point = { latitude: number; longitude: number };

export type Place = {
  name: string;
  /** `town`, or `gmina` for a gmina without its towns. */
  kind: string;
  /** south, west, north, east */
  bbox: number[];
  /** Indices into `arcs`; together they enclose the place under the even-odd rule. */
  arcs: number[];
  /** Indices into `arcs` of the coastline around the land; only places near the sea have them. */
  coast?: number[];
};

/** Arcs are latitude, longitude pairs, each pair relative to the one before it. */
export type PlaceBoundaries = { places: Place[]; arcs: number[][] };

export type PlaceReach = {
  name: string;
  kind: 'town' | 'gmina';
  areaKm2: number;
  /** Reachable part of the place's area, 0 to 1. */
  share: number;
};

type PlaceCoverage = {
  status: string;
  originWalk: { center: Point; radiusMeters: number };
  originStops: Point[];
  destinations: Array<{ stop: Point; circle: { radiusMeters: number } }>;
};

function arcCrossings(arc: number[], latitude: number): number[] {
  const found: number[] = [];
  let y = arc[0]!;
  let x = arc[1]!;

  for (let i = 2; i < arc.length; i += 2) {
    const nextY = y + arc[i]!;
    const nextX = x + arc[i + 1]!;

    if (y > latitude !== nextY > latitude) {
      found.push(x + ((latitude - y) * (nextX - x)) / (nextY - y));
    }

    y = nextY;
    x = nextX;
  }

  return found;
}

/** Sorted longitudes where the arcs cross a parallel; all values are scaled. */
function crossings({ arcs }: PlaceBoundaries, indices: number[], latitude: number): number[] {
  return indices
    .flatMap((index) => arcCrossings(arcs[index]!, latitude))
    .toSorted((first, second) => first - second);
}

export function placeContains(
  boundaries: PlaceBoundaries,
  place: Place,
  { latitude, longitude }: Point,
): boolean {
  const y = latitude * SCALE;
  const x = longitude * SCALE;
  const [south, west, north, east] = place.bbox;

  if (y < south! || y > north! || x < west! || x > east!) {
    return false;
  }

  return crossings(boundaries, place.arcs, y).filter((crossing) => crossing > x).length % 2 === 1;
}

/** West and east ends of the stretches of a parallel that are inside the place and on land. */
function landSpans(boundaries: PlaceBoundaries, place: Place, latitude: number): number[][] {
  const edges = crossings(boundaries, place.arcs, latitude);
  const land = place.coast ? crossings(boundaries, place.coast, latitude) : [-Infinity, Infinity];
  const spans: number[][] = [];

  for (let i = 0; i < edges.length; i += 2) {
    for (let j = 0; j < land.length; j += 2) {
      const span = [Math.max(edges[i]!, land[j]!), Math.min(edges[i + 1]!, land[j + 1]!)];

      if (span[0]! < span[1]!) {
        spans.push(span);
      }
    }
  }

  return spans;
}

/** Cells of the frame whose centre is on the place's land, and how many of those are marked. */
function countCells(boundaries: PlaceBoundaries, place: Place, frame: Frame, grid: Uint8Array) {
  const column = (x: number) =>
    Math.ceil(((x / SCALE - frame.west) * frame.metersPerLon) / CELL - 0.5);
  let cells = 0;
  let reached = 0;

  for (let row = 0; row < frame.height; row++) {
    const latitude = frame.south + ((row + 0.5) * CELL) / METERS_PER_DEGREE;

    for (const [from, to] of landSpans(boundaries, place, latitude * SCALE)) {
      for (let x = column(from!); x < column(to!); x++) {
        cells += 1;
        reached += grid[row * frame.width + x]!;
      }
    }
  }

  return { cells, reached };
}

/** Area and share come from the same cells, so the share cannot exceed 1. */
function reachIn(boundaries: PlaceBoundaries, place: Place, circles: Circle[]): PlaceReach {
  const [south, west, north, east] = place.bbox.map((value) => value / SCALE);
  const frame = frameFor({ south: south!, west: west!, north: north!, east: east! });
  const grid = new Uint8Array(frame.width * frame.height);
  circles.forEach((circle) => stampCircle(grid, frame, circle));
  const { cells, reached } = countCells(boundaries, place, frame, grid);

  return {
    name: place.name,
    kind: place.kind === 'town' ? 'town' : 'gmina',
    areaKm2: (reached * CELL * CELL) / 1e6,
    share: cells > 0 ? reached / cells : 0,
  };
}

/**
 * Reach in the place of the start (`null` outside the voivodeship) and in every other town holding a
 * reachable stop, largest area first.
 */
export function accessByPlace(
  response: PlaceCoverage,
  boundaries: PlaceBoundaries,
): { own: PlaceReach | null; towns: PlaceReach[] } {
  const { places } = boundaries;
  // As in the access summary: without a reachable stop the origin circle alone does not count.
  const ok = response.status === 'ok';
  const circles = ok ? walkingCircles(response) : [];
  const stops = ok
    ? [...response.originStops, ...response.destinations.map(({ stop }) => stop)]
    : [];
  const own = places.find((place) => placeContains(boundaries, place, response.originWalk.center));
  const towns = places
    .filter(
      (place) =>
        place !== own &&
        place.kind === 'town' &&
        stops.some((stop) => placeContains(boundaries, place, stop)),
    )
    .map((place) => reachIn(boundaries, place, circles))
    .toSorted(
      (first, second) =>
        second.areaKm2 - first.areaKm2 || first.name.localeCompare(second.name, 'pl'),
    );

  return { own: own ? reachIn(boundaries, own, circles) : null, towns };
}
