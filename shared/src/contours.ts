export type Point = { latitude: number; longitude: number };
export type ContourSource = { point: Point; minutes: number; radiusMeters: number };

type Value = { x: number; y: number; base: number; radius: number };
// Grid geometry in metres around the origin; grid cell (x, y) sits at (minX + x * spacing, minY + y * spacing).
type Frame = {
  origin: Point;
  cos: number;
  minX: number;
  minY: number;
  spacing: number;
  width: number;
  height: number;
};

const pointKey = (point: number[]) =>
  `${Math.round(point[0] * 1000)}:${Math.round(point[1] * 1000)}`;

function frameFor(values: Value[], origin: Point, cos: number): Frame {
  const bounds = values.reduce(
    (b, p) => ({
      minX: Math.min(b.minX, p.x - p.radius),
      maxX: Math.max(b.maxX, p.x + p.radius),
      minY: Math.min(b.minY, p.y - p.radius),
      maxY: Math.max(b.maxY, p.y + p.radius),
    }),
    { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity },
  );
  const spacing = Math.max(
    100,
    (bounds.maxX - bounds.minX) / 250,
    (bounds.maxY - bounds.minY) / 250,
  );
  bounds.minX -= spacing;
  bounds.maxX += spacing;
  bounds.minY -= spacing;
  bounds.maxY += spacing;
  return {
    origin,
    cos,
    minX: bounds.minX,
    minY: bounds.minY,
    spacing,
    width: Math.ceil((bounds.maxX - bounds.minX) / spacing) + 1,
    height: Math.ceil((bounds.maxY - bounds.minY) / spacing) + 1,
  };
}

/** Writes each source's arrival cost (base minutes + walking time) into every cell inside its circle. */
function stampSource(grid: Float32Array, frame: Frame, source: Value) {
  const { width, height, minX, minY, spacing } = frame;
  const x0 = Math.max(0, Math.floor((source.x - source.radius - minX) / spacing)),
    x1 = Math.min(width - 1, Math.ceil((source.x + source.radius - minX) / spacing));
  const y0 = Math.max(0, Math.floor((source.y - source.radius - minY) / spacing)),
    y1 = Math.min(height - 1, Math.ceil((source.y + source.radius - minY) / spacing));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const distance = Math.hypot(minX + x * spacing - source.x, minY + y * spacing - source.y);
      if (distance <= source.radius) {
        const index = y * width + x;
        grid[index] = Math.min(grid[index], source.base + distance / 72);
      }
    }
  }
}

function rasterize(values: Value[], frame: Frame): Float32Array {
  const grid = new Float32Array(frame.width * frame.height).fill(Infinity);
  for (const source of values) {
    stampSource(grid, frame, source);
  }
  return grid;
}

const EDGES = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 0],
];

/** Threshold crossings on the four edges of cell (x, y), in edge order. */
function cellIntersections(
  grid: Float32Array,
  width: number,
  x: number,
  y: number,
  threshold: number,
): number[][] {
  const i0 = y * width + x,
    i1 = i0 + 1,
    i2 = i0 + width + 1,
    i3 = i0 + width;
  const in0 = grid[i0] <= threshold;
  // Most cells have no crossing; skip them before allocating.
  if (
    in0 === grid[i1] <= threshold &&
    in0 === grid[i2] <= threshold &&
    in0 === grid[i3] <= threshold
  ) {
    return [];
  }
  const indices = [i0, i1, i2, i3];
  const coords = [
    [x, y],
    [x + 1, y],
    [x + 1, y + 1],
    [x, y + 1],
  ];
  const intersections: number[][] = [];
  for (const [a, b] of EDGES) {
    if (grid[indices[a]] <= threshold !== grid[indices[b]] <= threshold) {
      const va = grid[indices[a]],
        vb = grid[indices[b]],
        ratio = Number.isFinite(va) && Number.isFinite(vb) ? (threshold - va) / (vb - va) : 0.5;
      intersections.push(coords[a].map((n, i) => n + (coords[b][i] - n) * ratio));
    }
  }
  return intersections;
}

function contourSegments(
  grid: Float32Array,
  width: number,
  height: number,
  threshold: number,
): number[][][] {
  const segments: number[][][] = [];
  for (let y = 0; y < height - 1; y++) {
    for (let x = 0; x < width - 1; x++) {
      const intersections = cellIntersections(grid, width, x, y, threshold);
      for (let i = 0; i + 1 < intersections.length; i += 2) {
        segments.push([intersections[i], intersections[i + 1]]);
      }
    }
  }
  return segments;
}

function linkSegments(segments: number[][][]) {
  const links = new Map<string, number[][][]>();
  for (const segment of segments) {
    for (const point of segment) {
      const key = pointKey(point);
      if (!links.has(key)) {
        links.set(key, []);
      }
      links.get(key)!.push(segment);
    }
  }
  return links;
}

/** Grows one end of a line by joining unused segments that share its endpoint. */
function extendLine(
  line: number[][],
  end: number,
  remaining: Set<number[][]>,
  links: Map<string, number[][][]>,
) {
  let point = end ? line[line.length - 1] : line[0];
  while (true) {
    const next = links.get(pointKey(point))?.find((segment) => remaining.has(segment));
    if (!next) {
      break;
    }
    remaining.delete(next);
    const other = pointKey(next[0]) === pointKey(point) ? next[1] : next[0];
    if (end) {
      line.push(other);
    } else {
      line.unshift(other);
    }
    point = other;
  }
}

/** Joins segments into polylines, seeding each line from the first unused segment. */
function chainLines(segments: number[][][]): number[][][] {
  const links = linkSegments(segments);
  const remaining = new Set(segments);
  const lines: number[][][] = [];
  while (remaining.size > 0) {
    const seed = remaining.values().next().value!;
    remaining.delete(seed);
    const line = [seed[0], seed[1]];
    extendLine(line, 0, remaining, links);
    extendLine(line, 1, remaining, links);
    lines.push(line);
  }
  return lines;
}

function toPoint(frame: Frame, [x, y]: number[]): Point {
  return {
    latitude: frame.origin.latitude + (frame.minY + y * frame.spacing) / 110540,
    longitude: frame.origin.longitude + (frame.minX + x * frame.spacing) / (111320 * frame.cos),
  };
}

function projectSources(sources: ContourSource[], origin: Point, cos: number): Value[] {
  const project = (point: Point) => ({
    x: (point.longitude - origin.longitude) * 111320 * cos,
    y: (point.latitude - origin.latitude) * 110540,
  });
  return sources
    .map((source) => ({
      ...project(source.point),
      base: source.minutes,
      radius: source.radiusMeters,
    }))
    .filter((source) => source.radius > 0);
}

function contoursByThreshold(grid: Float32Array, frame: Frame, maximumMinutes: number) {
  const results: Array<{ minutes: number; lines: Point[][] }> = [];
  for (let threshold = 10; threshold <= Math.min(90, maximumMinutes); threshold += 10) {
    const lines = chainLines(contourSegments(grid, frame.width, frame.height, threshold));
    results.push({
      minutes: threshold,
      lines: lines.map((line) => line.map((point) => toPoint(frame, point))),
    });
  }
  return results;
}

// Returns sampled 10-minute isolines from the fastest destination circles.
export function buildContours(
  sources: ContourSource[],
  maximumMinutes: number,
): Array<{ minutes: number; lines: Point[][] }> {
  if (sources.length === 0 || maximumMinutes < 10) {
    return [];
  }
  const origin = sources[0].point;
  const cos = Math.cos((origin.latitude * Math.PI) / 180);
  const values = projectSources(sources, origin, cos);
  if (values.length === 0) {
    return [];
  }
  const frame = frameFor(values, origin, cos);
  return contoursByThreshold(rasterize(values, frame), frame, maximumMinutes);
}
