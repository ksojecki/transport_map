import type { Point } from '@ksojecki/transport-heat-map-shared';
import type { TimetableStore } from '../timetable-store/load.ts';

export const WALKING_SPEED = 1.2;
const BUCKET_SIZE = 0.001;

export type Stop = Point & { id: string; provider: string; name: string };
export type NearbyStop = { stop: Stop; walkSeconds: number };
type StopIndex = { buckets: Map<string, Stop[]> };

const stopIndexes = new WeakMap<TimetableStore, StopIndex>();
const stopObjects = new WeakMap<TimetableStore, Stop[]>();

// Response key order is id, provider, name, latitude, longitude; the store's differs.
export function stopObject(store: TimetableStore, index: number): Stop {
  let list = stopObjects.get(store);
  if (!list) {
    list = [];
    stopObjects.set(store, list);
  }
  if (!list[index]) {
    const s = store.stop(index);
    list[index] = {
      id: s.id,
      provider: s.provider,
      name: s.name,
      latitude: s.latitude,
      longitude: s.longitude,
    };
  }
  return list[index];
}

export const stopAtRow = (store: TimetableStore, row: number): Stop =>
  stopObject(store, store.rowStop(row));

function stopIndexFor(store: TimetableStore): StopIndex {
  let index = stopIndexes.get(store);
  if (!index) {
    const buckets = new Map<string, Stop[]>();
    for (const i of store.stopGridOrder()) {
      const stop = stopObject(store, i),
        key = `${Math.floor(stop.latitude / BUCKET_SIZE)}|${Math.floor(stop.longitude / BUCKET_SIZE)}`,
        bucket = buckets.get(key) ?? [];
      bucket.push(stop);
      buckets.set(key, bucket);
    }
    index = { buckets };
    stopIndexes.set(store, index);
  }
  return index;
}

export const rad = (n: number) => (n * Math.PI) / 180;

export function distance(a: Point, b: Point): number {
  const dLat = rad(b.latitude - a.latitude),
    dLon = rad(b.longitude - a.longitude),
    x =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

function reachable(stops: Stop[], point: Point, maxDistance: number): NearbyStop[] {
  return stops.flatMap((stop) => {
    const walkSeconds = distance(point, stop) / WALKING_SPEED;
    return walkSeconds <= maxDistance / WALKING_SPEED ? [{ stop, walkSeconds }] : [];
  });
}

/** Stops within maxDistance metres of point, found through the coordinate grid buckets. */
export function nearbyStops(
  store: TimetableStore,
  point: Point,
  maxDistance: number,
): NearbyStop[] {
  const { buckets } = stopIndexFor(store);
  const latRange = Math.ceil(maxDistance / 111_000 / BUCKET_SIZE) + 1;
  const lonRange =
    Math.ceil(
      maxDistance / (111_000 * Math.max(0.01, Math.cos(rad(point.latitude)))) / BUCKET_SIZE,
    ) + 1;
  const latBucket = Math.floor(point.latitude / BUCKET_SIZE),
    lonBucket = Math.floor(point.longitude / BUCKET_SIZE);
  const nearby: NearbyStop[] = [];
  for (let lat = latBucket - latRange; lat <= latBucket + latRange; lat++) {
    for (let lon = lonBucket - lonRange; lon <= lonBucket + lonRange; lon++) {
      for (const near of reachable(buckets.get(`${lat}|${lon}`) ?? [], point, maxDistance)) {
        nearby.push(near);
      }
    }
  }
  return nearby;
}
