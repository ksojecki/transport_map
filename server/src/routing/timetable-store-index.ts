// Derived indexes and string tables for the timetable store builder.
import type { Columns } from './timetable-store-format.ts';

export type Pattern = {
  route: number;
  nonRail: number;
  stop: number[];
  arr: number[];
  dep: number[];
  // pickup * 256 + drop-off
  type: number[];
};

export function encodeStrings(list: string[]): { off: Uint32Array; blob: Uint8Array } {
  const parts = list.map((text) => Buffer.from(text, 'utf8'));
  const off = new Uint32Array(list.length + 1);
  parts.forEach((part, i) => (off[i + 1] = off[i] + part.length));
  return { off, blob: Buffer.concat(parts) };
}
export function patternColumns(patterns: Pattern[]) {
  const patStart = new Uint32Array(patterns.length + 1);
  patterns.forEach((p, i) => (patStart[i + 1] = patStart[i] + p.stop.length));
  const types = patterns.flatMap((p) => p.type);
  return {
    patRoute: Uint16Array.from(patterns, (p) => p.route),
    patNonRail: Uint8Array.from(patterns, (p) => p.nonRail),
    patStart,
    patRowStop: Uint16Array.from(patterns.flatMap((p) => p.stop)),
    patRowArr: Int32Array.from(patterns.flatMap((p) => p.arr)),
    patRowDep: Int32Array.from(patterns.flatMap((p) => p.dep)),
    patRowPickup: Uint8Array.from(types, (t) => t >> 8),
    patRowDrop: Uint8Array.from(types, (t) => t & 255),
  } satisfies Partial<Columns>;
}
// Counting sort of (pattern, position) visits by stop.
export function indexVisits(patStart: Uint32Array, patRowStop: Uint16Array, stopCount: number) {
  const visitOff = new Uint32Array(stopCount + 1);
  for (const stop of patRowStop) {
    visitOff[stop + 1]++;
  }
  for (let i = 0; i < stopCount; i++) {
    visitOff[i + 1] += visitOff[i];
  }
  const visitPattern = new Uint32Array(patRowStop.length),
    visitPos = new Uint32Array(patRowStop.length),
    cursor = visitOff.slice(0, stopCount);
  for (let p = 0; p + 1 < patStart.length; p++) {
    for (let r = patStart[p]; r < patStart[p + 1]; r++) {
      const at = cursor[patRowStop[r]]++;
      visitPattern[at] = p;
      visitPos[at] = r - patStart[p];
    }
  }
  return { visitOff, visitPattern, visitPos };
}
// Trips per pattern in (first departure, trip index) order; the sort is stable over ascending trips.
export function indexPatternTrips(tripPattern: number[], firstDep: number[], patterns: number) {
  const lists = Array.from({ length: patterns }, () => [] as number[]);
  tripPattern.forEach((p, t) => lists[p].push(t));
  const patTripOff = new Uint32Array(patterns + 1);
  lists.forEach((list, p) => {
    list.sort((a, b) => firstDep[a] - firstDep[b]);
    patTripOff[p + 1] = patTripOff[p] + list.length;
  });
  return { patTripOff, patTrips: Uint32Array.from(lists.flat()) };
}
