/**
 * Drops landuse features that the grayscale Protomaps style never paints, or that are too small to
 * see, from a decoded (not gzipped) Mapbox Vector Tile. Only `landuse` is rewritten; every other
 * layer is copied byte for byte. Works on the raw protobuf, so no geometry is re-encoded.
 */

/** Landuse `kind` values that protomaps-leaflet's default style paints. */
export const PAINTED_LANDUSE_KINDS: ReadonlySet<string> = new Set([
  'allotments',
  'village_green',
  'playground',
  'national_park',
  'park',
  'cemetery',
  'protected_area',
  'nature_reserve',
  'forest',
  'golf_course',
  'hospital',
  'industrial',
  'school',
  'university',
  'college',
  'beach',
  'zoo',
  'military',
  'naval_base',
  'airfield',
  'wood',
  'scrub',
  'grassland',
  'grass',
  'glacier',
  'sand',
  'aerodrome',
  'pedestrian',
  'pier',
]);

/** Polygons whose bounding box is smaller than this (in 4096-unit tile extent, ~1.5 px) vanish. */
export const MIN_POLYGON_EXTENT = 24;

const LAYER_FIELD = 3;
const POLYGON_TYPE = 3;

type Cursor = { pos: number };
type Field = { tag: number; wire: number; start: number; end: number; value: number };

function readVarint(buffer: Buffer, cursor: Cursor): number {
  let result = 0;
  let shift = 0;
  let byte = 0x80;
  while (byte & 0x80) {
    byte = buffer[cursor.pos++] ?? 0;
    result += (byte & 0x7f) * 2 ** shift;
    shift += 7;
  }
  return result;
}

function writeVarint(value: number): Buffer {
  const bytes: number[] = [];
  let rest = value;
  while (rest >= 0x80) {
    bytes.push((rest % 0x80) | 0x80);
    rest = Math.floor(rest / 0x80);
  }
  bytes.push(rest);
  return Buffer.from(bytes);
}

function readField(buffer: Buffer, cursor: Cursor): Field {
  const key = readVarint(buffer, cursor);
  const [tag, wire] = [Math.floor(key / 8), key % 8];
  const start = cursor.pos;
  if (wire === 0) {
    const value = readVarint(buffer, cursor);
    return { tag, wire, start, end: cursor.pos, value };
  }
  const length = wire === 2 ? readVarint(buffer, cursor) : wire === 1 ? 8 : 4;
  const payloadStart = cursor.pos;
  cursor.pos += length;
  return { tag, wire, start: payloadStart, end: cursor.pos, value: 0 };
}

/** Splits a message into its top-level fields; `start`/`end` bound the payload (or varint). */
function readFields(buffer: Buffer): Field[] {
  const fields: Field[] = [];
  const cursor = { pos: 0 };
  while (cursor.pos < buffer.length) {
    fields.push(readField(buffer, cursor));
  }
  return fields;
}

function fieldBytes(buffer: Buffer, field: Field): Buffer {
  const header = writeVarint(field.tag * 8 + field.wire);
  const payload = buffer.subarray(field.start, field.end);
  return field.wire === 2
    ? Buffer.concat([header, writeVarint(payload.length), payload])
    : Buffer.concat([header, payload]);
}

function readPacked(buffer: Buffer, field: Field): number[] {
  const slice = buffer.subarray(field.start, field.end);
  const cursor = { pos: 0 };
  const values: number[] = [];
  while (cursor.pos < slice.length) {
    values.push(readVarint(slice, cursor));
  }
  return values;
}

function readStringValue(buffer: Buffer): string | undefined {
  const value = readFields(buffer).find((field) => field.tag === 1);
  return value ? buffer.toString('utf8', value.start, value.end) : undefined;
}

const unzigzag = (value: number): number => (value >> 1) ^ -(value & 1);

/** Vertex positions of a geometry command stream (MoveTo and LineTo; ClosePath has no vertex). */
function geometryPoints(commands: number[]): Array<[number, number]> {
  const points: Array<[number, number]> = [];
  let [x, y, index] = [0, 0, 0];
  while (index < commands.length) {
    const header = commands[index++]!;
    const pairs = header % 8 === 7 ? 0 : Math.floor(header / 8);
    for (let step = 0; step < pairs; step += 1) {
      x += unzigzag(commands[index++]!);
      y += unzigzag(commands[index++]!);
      points.push([x, y]);
    }
  }
  return points;
}

const span = (values: number[]): number =>
  values.reduce((max, value) => Math.max(max, value), -Infinity) -
  values.reduce((min, value) => Math.min(min, value), Infinity);

/** Largest bounding-box side of a feature geometry, in tile units. */
function geometryExtent(commands: number[]): number {
  const points = geometryPoints(commands);
  return Math.max(span(points.map(([x]) => x)), span(points.map(([, y]) => y)));
}

function keepFeature(feature: Buffer, kind: (tags: number[]) => string | undefined): boolean {
  const fields = readFields(feature);
  const tags = fields.find((field) => field.tag === 2);
  const type = fields.find((field) => field.tag === 3)?.value;
  const featureKind = tags ? kind(readPacked(feature, tags)) : undefined;
  if (featureKind === undefined || !PAINTED_LANDUSE_KINDS.has(featureKind)) {
    return false;
  }
  const geometry = fields.find((field) => field.tag === 4);
  return (
    type !== POLYGON_TYPE ||
    !geometry ||
    geometryExtent(readPacked(feature, geometry)) >= MIN_POLYGON_EXTENT
  );
}

/** Rewrites one `landuse` layer message with only the features worth keeping. */
function slimLandusePayload(layer: Buffer): Buffer {
  const fields = readFields(layer);
  const keys = fields.filter((f) => f.tag === 3).map((f) => layer.toString('utf8', f.start, f.end));
  const values = fields
    .filter((f) => f.tag === 4)
    .map((f) => readStringValue(layer.subarray(f.start, f.end)));
  const kindKey = keys.indexOf('kind');
  const kind = (tags: number[]) => {
    for (let i = 0; i < tags.length; i += 2) {
      if (tags[i] === kindKey) {
        return values[tags[i + 1]!];
      }
    }
    return undefined;
  };
  const kept = fields.filter(
    (field) => field.tag !== 2 || keepFeature(layer.subarray(field.start, field.end), kind),
  );
  return Buffer.concat(kept.map((field) => fieldBytes(layer, field)));
}

export function slimTile(tile: Buffer): Buffer {
  const parts = readFields(tile).map((field) => {
    if (field.tag !== LAYER_FIELD || field.wire !== 2) {
      return fieldBytes(tile, field);
    }
    const layer = tile.subarray(field.start, field.end);
    const name = readFields(layer).find((f) => f.tag === 1);
    if (!name || layer.toString('utf8', name.start, name.end) !== 'landuse') {
      return fieldBytes(tile, field);
    }
    const slim = slimLandusePayload(layer);
    return Buffer.concat([writeVarint(LAYER_FIELD * 8 + 2), writeVarint(slim.length), slim]);
  });
  return Buffer.concat(parts);
}
