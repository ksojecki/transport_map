// Loads the binary timetable store as zero-copy typed-array views.
import { createHash } from 'node:crypto';
import {
  assertLittleEndian,
  FORMAT_VERSION,
  HEADER,
  key,
  MAGIC,
  SECTIONS,
  type Columns,
  type Meta,
} from './timetable-store-format.ts';

export interface TimetableStore {
  rowCount: number;
  tripCount: number;
  stopCount: number;
  serviceCount: number;
  /** Service index, or -1. */
  serviceIndex(provider: string, serviceId: string): number;
  serviceProvider(service: number): string;
  serviceId(service: number): string;
  /** True when the service had at least one joined stop_times row (before null-time/coordinate skips); rail routes count only if includeRail. */
  serviceHasRows(service: number, includeRail: boolean): boolean;
  /** Stop index, or -1. */
  stopIndex(provider: string, stopId: string): number;
  stop(stop: number): {
    provider: string;
    id: string;
    name: string;
    latitude: number;
    longitude: number;
  };
  /** Rows departing the stop with from <= departure <= to, in (departure, row) order; a view, do not mutate. */
  departuresAt(stop: number, from: number, to: number): Uint32Array;
  rowStop(row: number): number;
  rowTrip(row: number): number;
  /** Zero-based position of the row inside its trip. */
  rowPosition(row: number): number;
  rowArrival(row: number): number;
  rowDeparture(row: number): number;
  /** GTFS pickup_type; 255 when unparsable. */
  rowPickup(row: number): number;
  rowDropOff(row: number): number;
  tripStart(trip: number): number;
  tripLength(trip: number): number;
  tripId(trip: number): string;
  tripService(trip: number): number;
  tripProvider(trip: number): string;
  tripRouteId(trip: number): string;
  tripRouteName(trip: number): string;
  tripRouteType(trip: number): number | null;
  /** The old SQL predicate (CAST(route_type AS INTEGER) outside the rail ranges); true when the route is not rail. */
  tripNonRail(trip: number): boolean;
}

function checkHeader(buffer: Buffer): void {
  if (buffer.length < HEADER || buffer.toString('ascii', 0, 4) !== MAGIC) {
    throw new Error('Timetable store: bad magic');
  }
  const version = buffer.readUInt32LE(4);
  if (version !== FORMAT_VERSION) {
    throw new Error(`Timetable store: unsupported version ${version}, expected ${FORMAT_VERSION}`);
  }
  const count = buffer.readUInt32LE(8);
  if (buffer.length < buffer.readUInt32LE(12) || buffer.length < HEADER + 12 * count) {
    throw new Error('Timetable store: truncated');
  }
  checkBody(buffer, count);
}
function checkBody(buffer: Buffer, count: number): void {
  const hash = createHash('sha256').update(buffer.subarray(HEADER)).digest();
  if (!hash.equals(buffer.subarray(16, HEADER))) {
    throw new Error('Timetable store: hash mismatch');
  }
  if (count !== SECTIONS.length) {
    throw new Error(`Timetable store: expected ${SECTIONS.length} sections, found ${count}`);
  }
}
// Pooled Buffers can start at any offset; typed-array views need alignment.
function aligned(buffer: Buffer): Buffer {
  if (buffer.byteOffset % 8 === 0) {
    return buffer;
  }
  const copy = Buffer.from(new ArrayBuffer(buffer.length));
  buffer.copy(copy);
  return copy;
}
function readColumns(bytes: Buffer): Columns {
  const c: Record<string, ArrayBufferView> = {};
  SECTIONS.forEach(([name, Ctor], id) => {
    const at = HEADER + 12 * id,
      offset = bytes.readUInt32LE(at + 4),
      length = bytes.readUInt32LE(at + 8);
    if (
      bytes.readUInt32LE(at) !== id ||
      offset % 8 !== 0 ||
      length % Ctor.BYTES_PER_ELEMENT !== 0 ||
      offset + length > bytes.length
    ) {
      throw new Error(`Timetable store: invalid section ${name}`);
    }
    c[name] = new Ctor(
      bytes.buffer as ArrayBuffer,
      bytes.byteOffset + offset,
      length / Ctor.BYTES_PER_ELEMENT,
    );
  });
  return c as unknown as Columns;
}
// First index in [lo, hi) whose departure is >= value (strict: > value).
function bound(dep: Int32Array, lo: number, hi: number, value: number, strict: boolean): number {
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (dep[mid] < value || (strict && dep[mid] === value)) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  return lo;
}

export function loadTimetableStore(buffer: Buffer): TimetableStore {
  assertLittleEndian();
  checkHeader(buffer);
  const col = readColumns(aligned(buffer));
  const meta = JSON.parse(Buffer.from(col.meta).toString('utf8')) as Meta;
  const serviceByKey = new Map(meta.services.map(([p, id], i) => [key(meta.providers[p], id), i]));
  const stopByKey = new Map(meta.stops.map(([p, id], i) => [key(meta.providers[p], id), i]));
  return {
    rowCount: col.rowStop.length,
    tripCount: col.tripStart.length,
    stopCount: meta.stops.length,
    serviceCount: meta.services.length,
    serviceIndex: (provider, id) => serviceByKey.get(key(provider, id)) ?? -1,
    serviceProvider: (s) => meta.providers[meta.services[s][0]],
    serviceId: (s) => meta.services[s][1],
    serviceHasRows: (s, includeRail) => (col.svcFlags[s] & (includeRail ? 1 : 2)) !== 0,
    stopIndex: (provider, id) => stopByKey.get(key(provider, id)) ?? -1,
    stop: (s) => ({
      provider: meta.providers[meta.stops[s][0]],
      id: meta.stops[s][1],
      name: meta.stops[s][2],
      latitude: col.stopLat[s],
      longitude: col.stopLon[s],
    }),
    departuresAt: (stop, from, to) => {
      const lo = col.stopOff[stop],
        hi = col.stopOff[stop + 1];
      return col.stopRow.subarray(
        bound(col.stopDep, lo, hi, from, false),
        bound(col.stopDep, lo, hi, to, true),
      );
    },
    rowStop: (r) => col.rowStop[r],
    rowTrip: (r) => col.rowTrip[r],
    rowPosition: (r) => r - col.tripStart[col.rowTrip[r]],
    rowArrival: (r) => col.rowArr[r],
    rowDeparture: (r) => col.rowDep[r],
    rowPickup: (r) => col.rowPickup[r],
    rowDropOff: (r) => col.rowDrop[r],
    tripStart: (t) => col.tripStart[t],
    tripLength: (t) => col.tripLen[t],
    tripId: (t) => meta.tripIds[t],
    tripService: (t) => col.tripSvc[t],
    tripProvider: (t) => meta.providers[meta.services[col.tripSvc[t]][0]],
    tripRouteId: (t) => meta.routes[col.tripRoute[t]][1],
    tripRouteName: (t) => meta.routes[col.tripRoute[t]][2],
    tripRouteType: (t) => meta.routes[col.tripRoute[t]][3],
    tripNonRail: (t) => col.tripNonRail[t] === 1,
  };
}
