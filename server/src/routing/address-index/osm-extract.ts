import { createReadStream } from 'node:fs';
import { readOsmPbf, type OsmPbfBlock } from '@osmix/pbf';
import { foldAddressText } from './address-fold.ts';
import type { AddressEntry } from './address-entry.ts';
import { createNearestPlace, type Place } from './nearest-place.ts';
import { decodeStrings, tagsOf, visitNodes, type Tags } from './pbf-nodes.ts';

export type Bounds = { south: number; west: number; north: number; east: number };

const PLACE_TYPES = new Set(['city', 'town', 'village', 'suburb']);
const LOCALITY_TYPES = new Set(['city', 'town', 'village']);
const STREET_TYPES = new Set([
  'motorway',
  'trunk',
  'primary',
  'secondary',
  'tertiary',
  'unclassified',
  'residential',
  'living_street',
  'pedestrian',
]);

/** Ways carry a node id until pass two resolves it; nodes carry their coordinates directly. */
type Candidate = Omit<AddressEntry, 'latitude' | 'longitude'>;
type Pending = Candidate & { nodeId?: number; latitude?: number; longitude?: number };
type Collected = { pending: Pending[]; places: Place[]; nodeIds: number[] };

function inside(bounds: Bounds, latitude: number, longitude: number): boolean {
  return (
    latitude >= bounds.south &&
    latitude <= bounds.north &&
    longitude >= bounds.west &&
    longitude <= bounds.east
  );
}

/** An empty city means "unknown": the nearest town or village fills it in later. */
function addressOf(tags: Tags): Candidate | undefined {
  const housenumber = tags['addr:housenumber']?.trim();
  const street = (tags['addr:street'] ?? tags['addr:place'])?.trim();
  if (!housenumber || !street) {
    return undefined;
  }
  const city = tags['addr:city']?.trim() ?? (tags['addr:street'] ? '' : street);
  return { kind: 'address', street, housenumber, city };
}

function placeOf(tags: Tags): Candidate | undefined {
  return tags.name && tags.place && PLACE_TYPES.has(tags.place)
    ? { kind: 'place', street: tags.name, housenumber: '', city: '' }
    : undefined;
}

function streetOf(tags: Tags): Candidate | undefined {
  return tags.name && tags.highway && STREET_TYPES.has(tags.highway)
    ? { kind: 'street', street: tags.name, housenumber: '', city: '' }
    : undefined;
}

/** One representative node per way (the middle one) keeps the id table small. */
function middleRef(deltas: number[]): number | undefined {
  const target = Math.floor(deltas.length / 2);
  return deltas.length === 0
    ? undefined
    : deltas.slice(0, target + 1).reduce((sum, delta) => sum + delta, 0);
}

function collectNodes(block: OsmPbfBlock, bounds: Bounds, found: Collected) {
  visitNodes(block, (_id, latitude, longitude, tags) => {
    if (!inside(bounds, latitude, longitude)) {
      return;
    }
    const t = tags();
    const entry = addressOf(t) ?? placeOf(t);
    if (entry) {
      found.pending.push({ ...entry, latitude, longitude });
    }
    if (t.name && t.place && LOCALITY_TYPES.has(t.place)) {
      found.places.push({ name: t.name, latitude, longitude });
    }
  });
}

function collectWays(block: OsmPbfBlock, found: Collected) {
  const strings = decodeStrings(block);
  for (const group of block.primitivegroup) {
    for (const way of group.ways) {
      const tags = tagsOf(strings, way.keys, way.vals);
      const entry = addressOf(tags) ?? streetOf(tags);
      const nodeId = middleRef(way.refs);
      if (entry && nodeId !== undefined) {
        found.pending.push({ ...entry, nodeId });
        found.nodeIds.push(nodeId);
      }
    }
  }
}

/** Pass one: address nodes and places arrive with coordinates; ways only name a node. */
async function collect(path: string, bounds: Bounds): Promise<Collected> {
  const { blocks } = await readOsmPbf(createReadStream(path));
  const found: Collected = { pending: [], places: [], nodeIds: [] };
  for await (const block of blocks) {
    collectNodes(block, bounds, found);
    collectWays(block, found);
  }
  return found;
}

function indexOfId(ids: Float64Array, id: number): number {
  let low = 0;
  let high = ids.length - 1;
  while (low <= high) {
    const mid = (low + high) >>> 1;
    const value = ids[mid]!;
    if (value === id) {
      return mid;
    }
    low = value < id ? mid + 1 : low;
    high = value < id ? high : mid - 1;
  }
  return -1;
}

type Located = { ids: Float64Array; latitudes: Float64Array; longitudes: Float64Array };

/** Pass two: nodes precede ways in a PBF, so reading stops at the first block holding ways. */
async function locate(path: string, nodeIds: number[]): Promise<Located> {
  const ids = Float64Array.from(new Set(nodeIds)).toSorted();
  const located: Located = {
    ids,
    latitudes: new Float64Array(ids.length).fill(Number.NaN),
    longitudes: new Float64Array(ids.length).fill(Number.NaN),
  };
  const { blocks } = await readOsmPbf(createReadStream(path));
  for await (const block of blocks) {
    visitNodes(block, (id, latitude, longitude) => {
      const at = indexOfId(ids, id);
      if (at >= 0) {
        located.latitudes[at] = latitude;
        located.longitudes[at] = longitude;
      }
    });
    if (block.primitivegroup.some((group) => group.ways.length > 0)) {
      break;
    }
  }
  return located;
}

function positionOf(item: Pending, located: Located) {
  if (item.nodeId === undefined) {
    return { latitude: item.latitude, longitude: item.longitude };
  }
  const at = indexOfId(located.ids, item.nodeId);
  return { latitude: located.latitudes[at], longitude: located.longitudes[at] };
}

type CityLookup = (latitude: number, longitude: number) => string;

/** Streets and city-less addresses take the city of the closest tagged address, then the nearest place. */
function toEntry(
  item: Pending,
  located: Located,
  bounds: Bounds,
  cityNear: CityLookup,
  nearestPlace: CityLookup,
): AddressEntry | undefined {
  const { latitude, longitude } = positionOf(item, located);
  if (latitude === undefined || longitude === undefined || !inside(bounds, latitude, longitude)) {
    return undefined;
  }
  const city =
    item.city ||
    (item.kind === 'place'
      ? ''
      : cityNear(latitude, longitude) || nearestPlace(latitude, longitude));
  return {
    kind: item.kind,
    street: item.street,
    housenumber: item.housenumber,
    city,
    latitude,
    longitude,
  };
}

/** One point per city per ~200 m keeps the lookup small; ~500 m cells with one ring reach ~1 km. */
function createCityNear(pending: Pending[], located: Located, bounds: Bounds): CityLookup {
  const sampled = new Map<string, Place>();
  for (const item of pending) {
    const { latitude, longitude } = positionOf(item, located);
    if (item.kind === 'address' && item.city && latitude !== undefined && longitude !== undefined) {
      if (inside(bounds, latitude, longitude)) {
        const key = `${item.city}|${Math.round(latitude / 0.002)}|${Math.round(longitude / 0.002)}`;
        sampled.set(key, { name: item.city, latitude, longitude });
      }
    }
  }
  return createNearestPlace([...sampled.values()], { cellDegrees: 0.005, maxRing: 1 });
}

const dedupeKey = (entry: AddressEntry) =>
  [entry.kind, foldAddressText(entry.street), entry.housenumber, foldAddressText(entry.city)].join(
    '|',
  );

/**
 * Streams a PBF twice and returns deduplicated address points, named streets and places inside
 * `bounds`. Memory holds one entry per result plus one id per way, never the whole file.
 */
export async function extractAddressEntries(path: string, bounds: Bounds): Promise<AddressEntry[]> {
  const { pending, places, nodeIds } = await collect(path, bounds);
  const located = await locate(path, nodeIds);
  const nearestPlace = createNearestPlace(places);
  const cityNear = createCityNear(pending, located, bounds);
  const seen = new Set<string>();
  return pending.flatMap((item) => {
    const entry = toEntry(item, located, bounds, cityNear, nearestPlace);
    if (!entry || seen.has(dedupeKey(entry))) {
      return [];
    }
    seen.add(dedupeKey(entry));
    return [entry];
  });
}
