// Builds the binary timetable store from the SQLite feed in one ordered pass.
// Width limits (the builder throws past them): services, routes, stops <= 65536 (u16 ids),
// trips <= 2^32, rows <= 2^32, total size < 4 GiB. Pickup/drop-off are u8; unparsable values
// become 255, which no consumer filter treats as a restriction (same as the raw strings before).
import { createHash } from 'node:crypto';
import type Database from 'better-sqlite3';
import {
  assertFits,
  assertLittleEndian,
  FORMAT_VERSION,
  HEADER,
  key,
  MAGIC,
  SECTIONS,
  U16_IDS,
  U32_MAX,
  type Columns,
  type Meta,
} from './timetable-store-format.ts';

// Same predicate as nonRailRouteFilter in routing.ts.
const NON_RAIL =
  '(r.route_type IS NULL OR (CAST(r.route_type AS INTEGER) NOT IN (1,2) AND CAST(r.route_type AS INTEGER) NOT BETWEEN 100 AND 199 AND CAST(r.route_type AS INTEGER) NOT BETWEEN 400 AND 499))';
const QUERY = `SELECT t.provider,s.trip_id,t.route_id,t.service_id,r.route_short_name,r.route_type,(${NON_RAIL}) AS non_rail,s.stop_id,s.arrival_time,s.departure_time,s.pickup_type,s.drop_off_type,p.stop_name,p.stop_lat,p.stop_lon FROM trips t CROSS JOIN stop_times s ON s.provider=t.provider AND s.trip_id=t.trip_id JOIN stops p ON p.provider=s.provider AND p.stop_id=s.stop_id LEFT JOIN routes r ON r.provider=t.provider AND r.route_id=t.route_id ORDER BY t.provider,s.trip_id,CAST(s.stop_sequence AS INTEGER)`;

type SqlRow = {
  provider: string;
  trip_id: string;
  route_id: string;
  service_id: string;
  route_short_name: string | null;
  route_type: string | number | null;
  non_rail: number;
  stop_id: string;
  arrival_time: string;
  departure_time: string;
  pickup_type: string | null;
  drop_off_type: string | null;
  stop_name: string | null;
  stop_lat: string;
  stop_lon: string;
};
type Times = { arrival: number; departure: number; latitude: number; longitude: number };
type State = {
  rowStop: Uint16Array;
  rowArr: Int32Array;
  rowDep: Int32Array;
  rowPickup: Uint8Array;
  rowDrop: Uint8Array;
  rowTrip: Uint32Array;
  ids: Record<'providers' | 'services' | 'routes' | 'stops', Map<string, number>>;
  meta: Meta;
  flags: number[];
  tripSvc: number[];
  tripRoute: number[];
  tripStart: number[];
  tripNonRail: number[];
  lat: number[];
  lon: number[];
  rows: number;
  openTrip: string;
};

function timeSeconds(value: string): number | null {
  const match = /^(\d+):(\d{2}):(\d{2})$/.exec(value);
  return match ? Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]) : null;
}
function parseRouteType(value: string | number | null): number | null {
  if (value === null || (typeof value === 'string' && !value.trim())) {
    return null;
  }
  const type = typeof value === 'number' ? value : Number(value);
  return Number.isInteger(type) ? type : null;
}
function parseType(value: string | null): number {
  const text = value || '0',
    number = Number(text);
  return Number.isInteger(number) && number >= 0 && number < 255 && String(number) === text
    ? number
    : 255;
}
const align8 = (n: number) => (n + 7) & ~7;
function intern(map: Map<string, number>, id: string, create: () => number): number {
  let index = map.get(id);
  if (index === undefined) {
    index = create();
    map.set(id, index);
  }
  return index;
}
function createState(n: number): State {
  return {
    rowStop: new Uint16Array(n),
    rowArr: new Int32Array(n),
    rowDep: new Int32Array(n),
    rowPickup: new Uint8Array(n),
    rowDrop: new Uint8Array(n),
    rowTrip: new Uint32Array(n),
    ids: { providers: new Map(), services: new Map(), routes: new Map(), stops: new Map() },
    meta: { providers: [], services: [], routes: [], stops: [], tripIds: [] },
    flags: [],
    tripSvc: [],
    tripRoute: [],
    tripStart: [],
    tripNonRail: [],
    lat: [],
    lon: [],
    rows: 0,
    openTrip: '',
  };
}
function parseTimes(row: SqlRow): Times | null {
  const arrival = timeSeconds(row.arrival_time),
    departure = timeSeconds(row.departure_time),
    latitude = Number(row.stop_lat),
    longitude = Number(row.stop_lon);
  if (
    arrival === null ||
    departure === null ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude)
  ) {
    return null;
  }
  return { arrival, departure, latitude, longitude };
}
function addStop(s: State, row: SqlRow, provider: number, times: Times): number {
  return intern(s.ids.stops, key(row.provider, row.stop_id), () => {
    s.lat.push(times.latitude);
    s.lon.push(times.longitude);
    return s.meta.stops.push([provider, row.stop_id, row.stop_name || row.stop_id]) - 1;
  });
}
function openTrip(s: State, row: SqlRow, provider: number, service: number): void {
  const route = intern(
    s.ids.routes,
    key(row.provider, row.route_id),
    () =>
      s.meta.routes.push([
        provider,
        row.route_id,
        row.route_short_name || row.route_id,
        parseRouteType(row.route_type),
      ]) - 1,
  );
  s.tripSvc.push(service);
  s.tripRoute.push(route);
  s.tripStart.push(s.rows);
  s.tripNonRail.push(row.non_rail ? 1 : 0);
  s.meta.tripIds.push(row.trip_id);
}
function addRow(s: State, row: SqlRow): void {
  const provider = intern(
    s.ids.providers,
    row.provider,
    () => s.meta.providers.push(row.provider) - 1,
  );
  const service = intern(s.ids.services, key(row.provider, row.service_id), () => {
    s.flags.push(0);
    return s.meta.services.push([provider, row.service_id]) - 1;
  });
  // Recorded before the skips below, like the old `active` set.
  s.flags[service] |= row.non_rail ? 3 : 1;
  const times = parseTimes(row);
  if (!times) {
    return;
  }
  const stop = addStop(s, row, provider, times);
  const rawTrip = `${row.provider}\0${row.trip_id}`;
  if (s.openTrip !== rawTrip) {
    s.openTrip = rawTrip;
    openTrip(s, row, provider, service);
  }
  writeRow(s, row, stop, times);
}
function writeRow(s: State, row: SqlRow, stop: number, times: Times): void {
  const at = s.rows++;
  s.rowStop[at] = stop;
  s.rowArr[at] = times.arrival;
  s.rowDep[at] = times.departure;
  s.rowPickup[at] = parseType(row.pickup_type);
  s.rowDrop[at] = parseType(row.drop_off_type);
  s.rowTrip[at] = s.tripStart.length - 1;
}
// Stop-major index: rows per stop in explicit (departure, row) order, so ties keep trip-major order.
function indexStops(s: State, stopCount: number) {
  const { rows, rowStop, rowDep } = s;
  const stopOff = new Uint32Array(stopCount + 1);
  for (let r = 0; r < rows; r++) {
    stopOff[rowStop[r] + 1]++;
  }
  for (let i = 0; i < stopCount; i++) {
    stopOff[i + 1] += stopOff[i];
  }
  const stopRow = new Uint32Array(rows),
    cursor = stopOff.slice(0, stopCount);
  for (let r = 0; r < rows; r++) {
    stopRow[cursor[rowStop[r]]++] = r;
  }
  sortRuns(stopOff, stopRow, rowDep);
  return { stopOff, stopRow, stopDep: Int32Array.from(stopRow, (r) => rowDep[r]) };
}
function sortRuns(stopOff: Uint32Array, stopRow: Uint32Array, rowDep: Int32Array): void {
  for (let i = 0; i + 1 < stopOff.length; i++) {
    if (stopOff[i + 1] - stopOff[i] > 1) {
      stopRow.subarray(stopOff[i], stopOff[i + 1]).sort((a, b) => rowDep[a] - rowDep[b] || a - b);
    }
  }
}
function toColumns(s: State): Columns {
  assertFits(s.meta.services.length, U16_IDS, 'services');
  assertFits(s.meta.routes.length, U16_IDS, 'routes');
  assertFits(s.meta.stops.length, U16_IDS, 'stops');
  assertFits(s.tripStart.length, U32_MAX, 'trips');
  const tripLen = Uint32Array.from(
    s.tripStart,
    (start, i) => (s.tripStart[i + 1] ?? s.rows) - start,
  );
  return {
    meta: Buffer.from(JSON.stringify(s.meta)),
    svcFlags: Uint8Array.from(s.flags),
    tripSvc: Uint16Array.from(s.tripSvc),
    tripRoute: Uint16Array.from(s.tripRoute),
    tripStart: Uint32Array.from(s.tripStart),
    tripLen,
    rowStop: s.rowStop.subarray(0, s.rows),
    rowArr: s.rowArr.subarray(0, s.rows),
    rowDep: s.rowDep.subarray(0, s.rows),
    rowPickup: s.rowPickup.subarray(0, s.rows),
    rowDrop: s.rowDrop.subarray(0, s.rows),
    rowTrip: s.rowTrip.subarray(0, s.rows),
    ...indexStops(s, s.meta.stops.length),
    stopLat: Float64Array.from(s.lat),
    stopLon: Float64Array.from(s.lon),
    tripNonRail: Uint8Array.from(s.tripNonRail),
  };
}
function serialize(columns: Columns): Buffer {
  let offset = align8(HEADER + 12 * SECTIONS.length);
  const placed = SECTIONS.map(([name]) => {
    const view = columns[name],
      at = offset;
    offset = align8(offset + view.byteLength);
    return { view, at };
  });
  assertFits(offset, U32_MAX, 'bytes');
  const out = Buffer.alloc(offset);
  out.write(MAGIC, 0, 'ascii');
  out.writeUInt32LE(FORMAT_VERSION, 4);
  out.writeUInt32LE(SECTIONS.length, 8);
  out.writeUInt32LE(offset, 12);
  placed.forEach(({ view, at }, id) => {
    out.writeUInt32LE(id, HEADER + 12 * id);
    out.writeUInt32LE(at, HEADER + 12 * id + 4);
    out.writeUInt32LE(view.byteLength, HEADER + 12 * id + 8);
    Buffer.from(view.buffer, view.byteOffset, view.byteLength).copy(out, at);
  });
  createHash('sha256').update(out.subarray(HEADER)).digest().copy(out, 16);
  return out;
}

export function buildTimetableStore(db: Database.Database): Buffer {
  assertLittleEndian();
  const { n } = db.prepare('SELECT count(*) AS n FROM stop_times').get() as { n: number };
  assertFits(n, U32_MAX, 'rows');
  const state = createState(n);
  for (const row of db.prepare(QUERY).iterate() as Iterable<SqlRow>) {
    addRow(state, row);
  }
  return serialize(toColumns(state));
}
