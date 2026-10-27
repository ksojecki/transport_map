// Loads the binary timetable store as zero-copy typed-array views; rows are virtual (trip start + position).
import { createHash } from 'node:crypto';
import {
  assertLittleEndian,
  FORMAT_VERSION,
  HEADER,
  key,
  MAGIC,
  NO_ROUTE_TYPE,
  SECTIONS,
  type Columns,
  type Meta,
} from './timetable-store-format.ts';
import { activeServiceIndices } from './timetable-store-calendar.ts';
import type { Bounds, ProviderBounds } from './calendar-bounds.ts';
import { departuresAt, rowAccess, strings } from './timetable-store-access.ts';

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
  /** Store stop indexes in the order of the SQLite `stops` table, rows with non-finite coordinates dropped. */
  stopGridOrder(): Uint32Array;
  /** Service indexes active on a YYYYMMDD date, across all feed providers (routing.ts activeServices). */
  activeServiceIndices(date: number): Set<number>;
  /** Raw YYYYMMDD coverage per feed provider, as the old SQL returned it. */
  coverageBounds(includeRail: boolean): ProviderBounds[];
  /** ISO-formatted overall availability, nulls when empty. */
  availability(includeRail: boolean): Bounds;
  /** Rows departing the stop with from <= departure <= to, in (departure, row) order; a fresh array. */
  departuresAt(
    stop: number,
    from: number,
    to: number,
    keep?: (trip: number) => boolean,
  ): Uint32Array;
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
export function loadTimetableStore(buffer: Buffer): TimetableStore {
  assertLittleEndian();
  checkHeader(buffer);
  const col = readColumns(aligned(buffer));
  const meta = JSON.parse(Buffer.from(col.meta).toString('utf8')) as Meta,
    { providers } = meta;
  const text = strings(col.strOff, col.strBlob),
    tripText = strings(col.tripIdOff, col.tripIdBlob);
  const serviceByKey = new Map(
    Array.from(col.svcStr, (id, i) => [key(providers[col.svcProvider[i]], text(id)), i]),
  );
  const stopByKey = new Map(
    Array.from(col.stopStrId, (id, i) => [key(providers[col.stopProvider[i]], text(id)), i]),
  );
  const tripCount = col.tripPattern.length,
    rowCount = col.tripRowStart[tripCount];
  return {
    rowCount,
    tripCount,
    stopCount: col.stopLat.length,
    serviceCount: col.svcStr.length,
    serviceIndex: (provider, id) => serviceByKey.get(key(provider, id)) ?? -1,
    serviceProvider: (s) => providers[col.svcProvider[s]],
    serviceId: (s) => text(col.svcStr[s]),
    serviceHasRows: (s, includeRail) => (col.svcFlags[s] & (includeRail ? 1 : 2)) !== 0,
    stopIndex: (provider, id) => stopByKey.get(key(provider, id)) ?? -1,
    stop: (s) => ({
      provider: providers[col.stopProvider[s]],
      id: text(col.stopStrId[s]),
      name: text(col.stopStrName[s]),
      latitude: col.stopLat[s],
      longitude: col.stopLon[s],
    }),
    stopGridOrder: () => col.stopGrid,
    activeServiceIndices: (date) => activeServiceIndices(col, date),
    coverageBounds: (includeRail) => meta.coverage[String(includeRail)],
    availability: (includeRail) => meta.availability[String(includeRail)],
    departuresAt: departuresAt(col, rowCount),
    ...rowAccess(col),
    tripStart: (t) => col.tripRowStart[t],
    tripLength: (t) => col.tripRowStart[t + 1] - col.tripRowStart[t],
    tripId: (t) => tripText(t),
    tripService: (t) => col.tripSvc[t],
    tripProvider: (t) => providers[col.svcProvider[col.tripSvc[t]]],
    tripRouteId: (t) => text(col.routeStrId[col.patRoute[col.tripPattern[t]]]),
    tripRouteName: (t) => text(col.routeStrName[col.patRoute[col.tripPattern[t]]]),
    tripRouteType: (t) => {
      const type = col.routeType[col.patRoute[col.tripPattern[t]]];
      return type === NO_ROUTE_TYPE ? null : type;
    },
    tripNonRail: (t) => col.patNonRail[col.tripPattern[t]] === 1,
  };
}
