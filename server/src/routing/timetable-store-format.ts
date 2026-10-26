// Shared layout definitions for the binary timetable store.
// Layout: 'HMTT' | version u32 | section count u32 | total length u32 | SHA-256 of bytes 48.. |
// section table (id, offset, length as u32) | 8-byte-aligned sections.
export const MAGIC = 'HMTT';
export const FORMAT_VERSION = 2;
export const HEADER = 48;
export const U16_IDS = 0x10000;
export const U32_MAX = 0xffffffff;

export type Meta = {
  providers: string[];
  services: Array<[number, string]>;
  routes: Array<[number, string, string, number | null]>;
  stops: Array<[number, string, string]>;
  tripIds: string[];
};
export type Columns = {
  meta: Uint8Array;
  svcFlags: Uint8Array;
  tripSvc: Uint16Array;
  tripRoute: Uint16Array;
  tripStart: Uint32Array;
  tripLen: Uint32Array;
  rowStop: Uint16Array;
  rowArr: Int32Array;
  rowDep: Int32Array;
  rowPickup: Uint8Array;
  rowDrop: Uint8Array;
  rowTrip: Uint32Array;
  stopOff: Uint32Array;
  stopRow: Uint32Array;
  stopDep: Int32Array;
  stopLat: Float64Array;
  stopLon: Float64Array;
  tripNonRail: Uint8Array;
};
export type ArrayCtor = {
  new (b: ArrayBuffer, o: number, n: number): ArrayBufferView;
  BYTES_PER_ELEMENT: number;
};
// Order is the section id; append only and bump FORMAT_VERSION on any change.
export const SECTIONS: Array<[keyof Columns, ArrayCtor]> = [
  ['meta', Uint8Array],
  ['svcFlags', Uint8Array],
  ['tripSvc', Uint16Array],
  ['tripRoute', Uint16Array],
  ['tripStart', Uint32Array],
  ['tripLen', Uint32Array],
  ['rowStop', Uint16Array],
  ['rowArr', Int32Array],
  ['rowDep', Int32Array],
  ['rowPickup', Uint8Array],
  ['rowDrop', Uint8Array],
  ['rowTrip', Uint32Array],
  ['stopOff', Uint32Array],
  ['stopRow', Uint32Array],
  ['stopDep', Int32Array],
  ['stopLat', Float64Array],
  ['stopLon', Float64Array],
  ['tripNonRail', Uint8Array],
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
