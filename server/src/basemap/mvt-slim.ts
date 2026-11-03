/**
 * Slims a decoded (not gzipped) Mapbox Vector Tile for a transit map: drops the `buildings` layer,
 * every `path` road (trails, footways, tracks, steps), minor `locality` place labels, settlement
 * labels with no served stop nearby, and landuse the grayscale Protomaps style
 * never paints, only paints faintly, or that is too small to see. Other layers are copied byte
 * for byte. Works on the raw protobuf, so no geometry is re-encoded.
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

/** Painted, but faint grey patches in the grayscale style; not worth their bytes. */
export const DECORATIVE_LANDUSE_KINDS: ReadonlySet<string> = new Set([
  'grass',
  'grassland',
  'scrub',
]);

/** Polygons whose bounding box is smaller than this (in 4096-unit tile extent, ~1.5 px) vanish. */
export const MIN_POLYGON_EXTENT = 24;

/** Zooms up to this one are the overview, where only large, clearly visible land areas stay. */
export const OVERVIEW_MAX_ZOOM = 11;

/** Polygon size floor for the overview (~12 px on the 512 px tiles the client draws). */
export const OVERVIEW_MIN_POLYGON_EXTENT = 96;

/** Landuse kinds still readable at overview scale; small facilities (schools, cemeteries) are not. */
export const OVERVIEW_LANDUSE_KINDS: ReadonlySet<string> = new Set([
  'forest',
  'wood',
  'park',
  'national_park',
  'protected_area',
  'nature_reserve',
  'industrial',
  'military',
  'airfield',
  'aerodrome',
  'beach',
  'sand',
]);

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

/** False for a polygon whose bounding box is too small to see. */
function isVisible(feature: Buffer, minExtent: number): boolean {
  const fields = readFields(feature);
  const geometry = fields.find((field) => field.tag === 4);
  const isPolygon = fields.find((field) => field.tag === 3)?.value === POLYGON_TYPE;
  return !isPolygon || !geometry || geometryExtent(readPacked(feature, geometry)) >= minExtent;
}

type Property = (key: string) => string | undefined;
type FeatureRule = (property: Property, feature: Buffer) => boolean;

const landuseRule =
  ({ zoom }: SlimOptions): FeatureRule =>
  (property, feature) => {
    const kind = property('kind');
    const overview = zoom !== undefined && zoom <= OVERVIEW_MAX_ZOOM;
    return (
      kind !== undefined &&
      PAINTED_LANDUSE_KINDS.has(kind) &&
      !DECORATIVE_LANDUSE_KINDS.has(kind) &&
      (!overview || OVERVIEW_LANDUSE_KINDS.has(kind)) &&
      isVisible(feature, overview ? OVERVIEW_MIN_POLYGON_EXTENT : MIN_POLYGON_EXTENT)
    );
  };

/** `kind=path` is every footway, trail, track, steps and sidewalk. */
const keepRoad: FeatureRule = (property) => property('kind') !== 'path';

/** Nameless-in-practice spots (meadows, hollows, single farms) that locals never use as places. */
const MINOR_PLACE_DETAILS: ReadonlySet<string> = new Set(['locality', 'isolated_dwelling']);

/** Settlement labels; country and region labels are not tied to a place you travel to. */
const SETTLEMENT_KINDS: ReadonlySet<string> = new Set(['locality', 'neighbourhood', 'macrohood']);
const TILE_EXTENT = 4096;

/** The tile position (0-1 fractions) of a point feature, from its MoveTo command. */
function pointOf(feature: Buffer): [number, number] | undefined {
  const geometry = readFields(feature).find((field) => field.tag === 4);
  const commands = geometry ? readPacked(feature, geometry) : [];
  return commands.length >= 3
    ? [unzigzag(commands[1]!) / TILE_EXTENT, unzigzag(commands[2]!) / TILE_EXTENT]
    : undefined;
}

export type SlimOptions = {
  /** True when a served stop is near the given tile position (0-1 fractions). Omit to keep all. */
  isReachable?: (x: number, y: number) => boolean;
  /** Tile zoom; overview zooms keep fewer, larger land areas. Omit for the detailed rules. */
  zoom?: number;
};

const placeRule =
  ({ isReachable }: SlimOptions): FeatureRule =>
  (property, feature) => {
    const kind = property('kind') ?? '';
    if (kind === 'locality' && MINOR_PLACE_DETAILS.has(property('kind_detail') ?? '')) {
      return false;
    }
    const point = isReachable && SETTLEMENT_KINDS.has(kind) ? pointOf(feature) : undefined;
    return !point || !isReachable || isReachable(point[0], point[1]);
  };

const featureRules = (options: SlimOptions): Record<string, FeatureRule> => ({
  landuse: landuseRule(options),
  roads: keepRoad,
  places: placeRule(options),
});
/** Layers left out of the tile completely. */
const DROPPED_LAYERS: ReadonlySet<string> = new Set(['buildings', 'pois']);

/** Rewrites one layer message with only the features its rule keeps. */
function filterLayerPayload(layer: Buffer, rule: FeatureRule): Buffer {
  const fields = readFields(layer);
  const keys = fields.filter((f) => f.tag === 3).map((f) => layer.toString('utf8', f.start, f.end));
  const values = fields
    .filter((f) => f.tag === 4)
    .map((f) => readStringValue(layer.subarray(f.start, f.end)));
  const propertyOf = (feature: Buffer): Property => {
    const tags = featureTags(feature);
    return (key) => {
      const keyIndex = keys.indexOf(key);
      for (let i = 0; i < tags.length; i += 2) {
        if (tags[i] === keyIndex) {
          return values[tags[i + 1]!];
        }
      }
      return undefined;
    };
  };
  const kept = fields.filter((field) => {
    if (field.tag !== 2) {
      return true;
    }
    const feature = layer.subarray(field.start, field.end);
    return rule(propertyOf(feature), feature);
  });
  return Buffer.concat(kept.map((field) => fieldBytes(layer, field)));
}

function featureTags(feature: Buffer): number[] {
  const tags = readFields(feature).find((field) => field.tag === 2);
  return tags ? readPacked(feature, tags) : [];
}

function slimLayer(tile: Buffer, field: Field, rules: Record<string, FeatureRule>): Buffer {
  const layer = tile.subarray(field.start, field.end);
  const nameField = readFields(layer).find((f) => f.tag === 1);
  const name = nameField ? layer.toString('utf8', nameField.start, nameField.end) : '';
  if (DROPPED_LAYERS.has(name)) {
    return Buffer.alloc(0);
  }
  const rule = rules[name];
  if (!rule) {
    return fieldBytes(tile, field);
  }
  const slim = filterLayerPayload(layer, rule);
  return Buffer.concat([writeVarint(LAYER_FIELD * 8 + 2), writeVarint(slim.length), slim]);
}

export function slimTile(tile: Buffer, options: SlimOptions = {}): Buffer {
  const rules = featureRules(options);
  const parts = readFields(tile).map((field) =>
    field.tag === LAYER_FIELD && field.wire === 2
      ? slimLayer(tile, field, rules)
      : fieldBytes(tile, field),
  );
  return Buffer.concat(parts);
}
