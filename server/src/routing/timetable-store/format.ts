import type { Bounds, ProviderBounds } from '../coverage/calendar-bounds.ts';
// Shared layout definitions for the binary timetable store.
// Layout: 'HMTT' | version u32 | section count u32 | total length u32 | SHA-256 of bytes 48.. |
// section table (id, offset, length as u32) | 8-byte-aligned sections.
export const MAGIC = 'HMTT';
export const FORMAT_VERSION = 4;
export const HEADER = 48;
export const U16_IDS = 0x10000;
export const U32_MAX = 0xffffffff;

// Provider names and the small precomputed summaries stay in JSON, keyed by String(includeRail);
// every other string lives in the blob tables.
export type Meta = {
  providers: string[];
  coverage: Record<string, ProviderBounds[]>;
  availability: Record<string, Bounds>;
};
export type Columns = {
  meta: Uint8Array;
  // Services, indexed by service id.
  svcFlags: Uint8Array;
  svcProvider: Uint16Array;
  svcStr: Uint32Array;
  // String table: entry i is strBlob[strOff[i]..strOff[i+1]); tripIds has its own table, indexed by trip.
  strOff: Uint32Array;
  strBlob: Uint8Array;
  tripIdOff: Uint32Array;
  tripIdBlob: Uint8Array;
  // Stops and routes; names/ids are indexes into the string table.
  stopProvider: Uint16Array;
  stopStrId: Uint32Array;
  stopStrName: Uint32Array;
  stopLat: Float64Array;
  stopLon: Float64Array;
  routeProvider: Uint16Array;
  routeStrId: Uint32Array;
  routeStrName: Uint32Array;
  routeType: Int32Array;
  // Patterns: distinct (route, rail flag, stop sequence, relative times, pickup/drop-off) shapes.
  patRoute: Uint16Array;
  patNonRail: Uint8Array;
  patStart: Uint32Array;
  patRowStop: Uint16Array;
  patRowArr: Int32Array;
  patRowDep: Int32Array;
  patRowPickup: Uint8Array;
  patRowDrop: Uint8Array;
  // Trips of each pattern ordered by (first departure, trip index).
  patTripOff: Uint32Array;
  patTrips: Uint32Array;
  // Trips in (provider, trip_id) order; tripRowStart has trips + 1 entries (virtual row ids).
  tripPattern: Uint32Array;
  tripFirstDep: Int32Array;
  tripSvc: Uint16Array;
  tripRowStart: Uint32Array;
  // Per stop, the (pattern, position) pairs that visit it.
  visitOff: Uint32Array;
  visitPattern: Uint32Array;
  visitPos: Uint32Array;
  // Store stop indexes in the row order of the `stops` table, minus rows with non-finite coordinates.
  stopGrid: Uint32Array;
  // calendar rows (feed providers only): service, start/end YYYYMMDD, weekday bits (bit 0 = Sunday).
  calService: Uint16Array;
  calStart: Uint32Array;
  calEnd: Uint32Array;
  calDays: Uint8Array;
  // calendar_dates rows in table order: service, YYYYMMDD, exception type (1 added, 2 removed).
  cdService: Uint16Array;
  cdDate: Uint32Array;
  cdType: Uint8Array;
};
export type ArrayCtor = {
  new (b: ArrayBuffer, o: number, n: number): ArrayBufferView;
  BYTES_PER_ELEMENT: number;
};
// Order is the section id; append only and bump FORMAT_VERSION on any change.
export const SECTIONS: Array<[keyof Columns, ArrayCtor]> = [
  ['meta', Uint8Array],
  ['svcFlags', Uint8Array],
  ['svcProvider', Uint16Array],
  ['svcStr', Uint32Array],
  ['strOff', Uint32Array],
  ['strBlob', Uint8Array],
  ['tripIdOff', Uint32Array],
  ['tripIdBlob', Uint8Array],
  ['stopProvider', Uint16Array],
  ['stopStrId', Uint32Array],
  ['stopStrName', Uint32Array],
  ['stopLat', Float64Array],
  ['stopLon', Float64Array],
  ['routeProvider', Uint16Array],
  ['routeStrId', Uint32Array],
  ['routeStrName', Uint32Array],
  ['routeType', Int32Array],
  ['patRoute', Uint16Array],
  ['patNonRail', Uint8Array],
  ['patStart', Uint32Array],
  ['patRowStop', Uint16Array],
  ['patRowArr', Int32Array],
  ['patRowDep', Int32Array],
  ['patRowPickup', Uint8Array],
  ['patRowDrop', Uint8Array],
  ['patTripOff', Uint32Array],
  ['patTrips', Uint32Array],
  ['tripPattern', Uint32Array],
  ['tripFirstDep', Int32Array],
  ['tripSvc', Uint16Array],
  ['tripRowStart', Uint32Array],
  ['visitOff', Uint32Array],
  ['visitPattern', Uint32Array],
  ['visitPos', Uint32Array],
  ['stopGrid', Uint32Array],
  ['calService', Uint16Array],
  ['calStart', Uint32Array],
  ['calEnd', Uint32Array],
  ['calDays', Uint8Array],
  ['cdService', Uint16Array],
  ['cdDate', Uint32Array],
  ['cdType', Uint8Array],
];

export function assertFits(count: number, max: number, what: string): void {
  if (count > max) {
    throw new Error(`Timetable store: ${count} ${what} exceed the limit of ${max}`);
  }
}
export function assertLittleEndian(): void {
  if (new Uint8Array(new Uint16Array([1]).buffer)[0] !== 1) {
    throw new Error('Timetable store requires a little-endian platform');
  }
}
export const key = (provider: string, id: string) => JSON.stringify([provider, id]);
// Stored route type for "unknown".
export const NO_ROUTE_TYPE = -(2 ** 31);
