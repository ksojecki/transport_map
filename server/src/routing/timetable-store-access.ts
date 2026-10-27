// Row and departure lookups over the pattern columns.
import type { Columns } from './timetable-store-format.ts';
import type { TimetableStore } from './timetable-store-load.ts';

// First index in [lo, hi) whose trip departs at >= value (strict: > value).
function bound(
  trips: Uint32Array,
  firstDep: Int32Array,
  lo: number,
  hi: number,
  value: number,
  strict: boolean,
): number {
  while (lo < hi) {
    const mid = (lo + hi) >>> 1,
      dep = firstDep[trips[mid]];
    if (dep < value || (strict && dep === value)) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  return lo;
}
// Packed (departure, row) key: exact in a double while the departure span times the stride fits 2^53.
function packedKeys(rows: Uint32Array, deps: Int32Array, stride: number): Float64Array | null {
  let min = Infinity,
    max = -Infinity;
  for (const dep of deps) {
    min = Math.min(min, dep);
    max = Math.max(max, dep);
  }
  if ((max - min + 1) * stride > Number.MAX_SAFE_INTEGER) {
    return null;
  }
  const keys = new Float64Array(rows.length);
  for (let i = 0; i < rows.length; i++) {
    keys[i] = (deps[i] - min) * stride + rows[i];
  }
  return keys;
}
// Orders by (departure, row). A single pattern's visit is already ordered, so the sort is skipped then.
function sortByDeparture(rows: Uint32Array, deps: Int32Array, stride: number): Uint32Array {
  const ordered = deps.every(
    (dep, i) => i === 0 || dep > deps[i - 1] || (dep === deps[i - 1] && rows[i] > rows[i - 1]),
  );
  if (ordered) {
    return rows;
  }
  const keys = packedKeys(rows, deps, stride);
  if (!keys) {
    const order = rows.map((_, i) => i).toSorted((a, b) => deps[a] - deps[b] || rows[a] - rows[b]);
    return Uint32Array.from(order, (i) => rows[i]);
  }
  keys.sort();
  for (let i = 0; i < keys.length; i++) {
    rows[i] = keys[i] % stride;
  }
  return rows;
}
export function strings(off: Uint32Array, blob: Uint8Array) {
  const bytes = Buffer.from(blob.buffer, blob.byteOffset, blob.byteLength);
  // Decoded on demand; dropped wholesale at the cap so memory stays bounded.
  let cache = new Map<number, string>();
  return (i: number) => {
    let text = cache.get(i);
    if (text === undefined) {
      if (cache.size >= 32768) {
        cache = new Map();
      }
      text = bytes.toString('utf8', off[i], off[i + 1]);
      cache.set(i, text);
    }
    return text;
  };
}

// Trip range [first, last) of a stop visit whose departures fall in [from, to].
function visitRange(col: Columns, v: number, from: number, to: number): [number, number] {
  const pattern = col.visitPattern[v],
    rel = col.patRowDep[col.patStart[pattern] + col.visitPos[v]],
    end = col.patTripOff[pattern + 1];
  const first = bound(
    col.patTrips,
    col.tripFirstDep,
    col.patTripOff[pattern],
    end,
    from - rel,
    false,
  );
  return [first, bound(col.patTrips, col.tripFirstDep, first, end, to - rel, true)];
}

export function departuresAt(col: Columns, rowCount: number): TimetableStore['departuresAt'] {
  return (stop, from, to, keep) => {
    const visitStart = col.visitOff[stop],
      visits = col.visitOff[stop + 1] - visitStart;
    // Two passes size the typed arrays exactly instead of growing number[]s.
    const ranges = Array.from({ length: visits }, (_, k) =>
      visitRange(col, visitStart + k, from, to),
    );
    const total = ranges.reduce((sum, [first, last]) => sum + last - first, 0);
    let rows = new Uint32Array(total),
      deps = new Int32Array(total);
    let n = 0;
    ranges.forEach(([first, last], k) => {
      const v = visitStart + k,
        pos = col.visitPos[v],
        rel = col.patRowDep[col.patStart[col.visitPattern[v]] + pos];
      for (let i = first; i < last; i++) {
        const trip = col.patTrips[i];
        if (keep && !keep(trip)) {
          continue;
        }
        rows[n] = col.tripRowStart[trip] + pos;
        deps[n++] = col.tripFirstDep[trip] + rel;
      }
    });
    if (n < total) {
      rows = rows.subarray(0, n);
      deps = deps.subarray(0, n);
    }
    return sortByDeparture(rows, deps, rowCount);
  };
}
// The row accessors hit one trip repeatedly, so the last resolved trip is cached:
// pattern row = row + delta for rows in [lo, hi).
export function rowAccess(col: Columns) {
  const tripCount = col.tripPattern.length;
  // First trip that may hold the first row of each 64-row bucket; narrows the search to a few trips.
  const shift = 6,
    buckets = new Uint32Array(Math.ceil((col.tripRowStart[tripCount] + 1) / 64) + 1);
  for (let t = 0, b = 0; b < buckets.length; b++) {
    while (t < tripCount && col.tripRowStart[t + 1] <= b << shift) {
      t++;
    }
    buckets[b] = t;
  }
  let lo = 0,
    hi = 0,
    delta = 0,
    current = 0;
  const locate = (row: number) => {
    if (row >= lo && row < hi) {
      return;
    }
    let a = buckets[row >> shift],
      b = Math.min(tripCount, buckets[(row >> shift) + 1] + 1);
    while (a < b) {
      const mid = (a + b) >>> 1;
      if (col.tripRowStart[mid + 1] <= row) {
        a = mid + 1;
      } else {
        b = mid;
      }
    }
    current = a;
    lo = col.tripRowStart[a];
    hi = col.tripRowStart[a + 1];
    delta = col.patStart[col.tripPattern[a]] - lo;
  };
  return {
    rowStop: (r: number) => (locate(r), col.patRowStop[r + delta]),
    rowTrip: (r: number) => (locate(r), current),
    rowPosition: (r: number) => (locate(r), r - lo),
    rowArrival: (r: number) => (locate(r), col.tripFirstDep[current] + col.patRowArr[r + delta]),
    rowDeparture: (r: number) => (locate(r), col.tripFirstDep[current] + col.patRowDep[r + delta]),
    rowPickup: (r: number) => (locate(r), col.patRowPickup[r + delta]),
    rowDropOff: (r: number) => (locate(r), col.patRowDrop[r + delta]),
  };
}
