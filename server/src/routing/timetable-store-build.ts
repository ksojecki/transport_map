// Builds the binary timetable store from the SQLite feed in one ordered pass: each trip is folded
// into a pattern (its shape relative to the first departure) as soon as its rows are complete.
// Width limits (the builder throws past them): services, routes, stops, patterns <= 65536 (u16 ids),
// trips <= 2^32, rows <= 2^32, total size < 4 GiB. Pickup/drop-off are u8; unparsable values
// become 255, which no consumer filter treats as a restriction (same as the raw strings before).
import type Database from 'better-sqlite3';
import { nonRailRouteFilter, queryAvailability, queryCoverageBounds } from './calendar-bounds.ts';
import { calendarColumns } from './timetable-store-calendar.ts';
import {
  assertFits,
  assertLittleEndian,
  key,
  NO_ROUTE_TYPE,
  U16_IDS,
  U32_MAX,
  type Columns,
  type Meta,
} from './timetable-store-format.ts';
import {
  encodeStrings,
  indexPatternTrips,
  indexVisits,
  patternColumns,
  type Pattern,
} from './timetable-store-index.ts';
import { serialize } from './timetable-store-serialize.ts';

const QUERY = `SELECT t.provider,s.trip_id,t.route_id,t.service_id,r.route_short_name,r.route_type,(${nonRailRouteFilter}) AS non_rail,s.stop_id,s.arrival_time,s.departure_time,s.pickup_type,s.drop_off_type,p.stop_name,p.stop_lat,p.stop_lon FROM trips t CROSS JOIN stop_times s ON s.provider=t.provider AND s.trip_id=t.trip_id JOIN stops p ON p.provider=s.provider AND p.stop_id=s.stop_id LEFT JOIN routes r ON r.provider=t.provider AND r.route_id=t.route_id ORDER BY t.provider,s.trip_id,CAST(s.stop_sequence AS INTEGER)`;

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
type OpenTrip = Pattern & { service: number };
type State = {
  ids: Record<'providers' | 'services' | 'routes' | 'stops' | 'patterns', Map<string, number>>;
  providers: string[];
  strings: string[];
  tripIds: string[];
  flags: number[];
  svcProvider: number[];
  svcStr: number[];
  stopProvider: number[];
  stopStrId: number[];
  stopStrName: number[];
  lat: number[];
  lon: number[];
  routeProvider: number[];
  routeStrId: number[];
  routeStrName: number[];
  routeType: number[];
  patterns: Pattern[];
  tripPattern: number[];
  tripFirstDep: number[];
  tripSvc: number[];
  openKey: string;
  open: OpenTrip | null;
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
function intern(map: Map<string, number>, id: string, create: () => number): number {
  let index = map.get(id);
  if (index === undefined) {
    index = create();
    map.set(id, index);
  }
  return index;
}
function createState(): State {
  return {
    ids: {
      providers: new Map(),
      services: new Map(),
      routes: new Map(),
      stops: new Map(),
      patterns: new Map(),
    },
    providers: [],
    strings: [],
    tripIds: [],
    flags: [],
    svcProvider: [],
    svcStr: [],
    stopProvider: [],
    stopStrId: [],
    stopStrName: [],
    lat: [],
    lon: [],
    routeProvider: [],
    routeStrId: [],
    routeStrName: [],
    routeType: [],
    patterns: [],
    tripPattern: [],
    tripFirstDep: [],
    tripSvc: [],
    openKey: '',
    open: null,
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
const str = (s: State, text: string) => s.strings.push(text) - 1;
function addStop(s: State, row: SqlRow, provider: number, times: Times): number {
  return intern(s.ids.stops, key(row.provider, row.stop_id), () => {
    s.lat.push(times.latitude);
    s.lon.push(times.longitude);
    s.stopProvider.push(provider);
    s.stopStrId.push(str(s, row.stop_id));
    return s.stopStrName.push(str(s, row.stop_name || row.stop_id)) - 1;
  });
}
function routeOf(s: State, row: SqlRow, provider: number): number {
  return intern(s.ids.routes, key(row.provider, row.route_id), () => {
    const type = parseRouteType(row.route_type);
    s.routeProvider.push(provider);
    s.routeStrId.push(str(s, row.route_id));
    s.routeStrName.push(str(s, row.route_short_name || row.route_id));
    return s.routeType.push(type ?? NO_ROUTE_TYPE) - 1;
  });
}
// Identical keys share one pattern, so the key must hold everything that affects output
// besides the first departure, id and service.
function patternOf(s: State, trip: OpenTrip, arr: number[], dep: number[]): number {
  const words = [trip.route, trip.nonRail];
  trip.stop.forEach((stop, i) => words.push(stop, arr[i], dep[i], trip.type[i]));
  const patternKey = Buffer.from(Int32Array.from(words).buffer).toString('latin1');
  return intern(s.ids.patterns, patternKey, () => {
    const { route, nonRail, stop, type } = trip;
    return s.patterns.push({ route, nonRail, stop, arr, dep, type }) - 1;
  });
}
// Folds the finished trip into its pattern (times relative to the first departure).
function closeTrip(s: State): void {
  const trip = s.open;
  if (!trip) {
    return;
  }
  s.open = null;
  const first = trip.dep[0];
  const arr = trip.arr.map((v) => v - first),
    dep = trip.dep.map((v) => v - first);
  s.tripPattern.push(patternOf(s, trip, arr, dep));
  s.tripFirstDep.push(first);
  s.tripSvc.push(trip.service);
}
function openTrip(s: State, row: SqlRow, provider: number, service: number): OpenTrip {
  closeTrip(s);
  s.openKey = `${row.provider}\0${row.trip_id}`;
  s.tripIds.push(row.trip_id);
  s.open = {
    route: routeOf(s, row, provider),
    service,
    nonRail: row.non_rail ? 1 : 0,
    stop: [],
    arr: [],
    dep: [],
    type: [],
  };
  return s.open;
}
function serviceOf(s: State, row: SqlRow, provider: number): number {
  const service = intern(s.ids.services, key(row.provider, row.service_id), () => {
    s.flags.push(0);
    s.svcProvider.push(provider);
    return s.svcStr.push(str(s, row.service_id)) - 1;
  });
  // Recorded before the skips in addRow, like the old `active` set.
  s.flags[service] |= row.non_rail ? 3 : 1;
  return service;
}
function addRow(s: State, row: SqlRow): void {
  const provider = intern(s.ids.providers, row.provider, () => s.providers.push(row.provider) - 1);
  const service = serviceOf(s, row, provider);
  const times = parseTimes(row);
  if (!times) {
    return;
  }
  const stop = addStop(s, row, provider, times);
  const open =
    s.openKey === `${row.provider}\0${row.trip_id}` && s.open
      ? s.open
      : openTrip(s, row, provider, service);
  open.stop.push(stop);
  open.arr.push(times.arrival);
  open.dep.push(times.departure);
  open.type.push(parseType(row.pickup_type) * 256 + parseType(row.drop_off_type));
}
function checkLimits(s: State): void {
  assertFits(s.svcStr.length, U16_IDS, 'services');
  assertFits(s.routeType.length, U16_IDS, 'routes');
  assertFits(s.stopStrId.length, U16_IDS, 'stops');
  assertFits(s.patterns.length, U16_IDS, 'patterns');
  assertFits(s.providers.length, U16_IDS, 'providers');
  assertFits(s.tripPattern.length, U32_MAX, 'trips');
}
function meta(s: State, db: Database.Database): Meta {
  const rails = [true, false];
  return {
    providers: s.providers,
    coverage: Object.fromEntries(rails.map((r) => [String(r), queryCoverageBounds(db, r)])),
    availability: Object.fromEntries(rails.map((r) => [String(r), queryAvailability(db, r)])),
  };
}
function toColumns(s: State, db: Database.Database): Columns {
  closeTrip(s);
  checkLimits(s);
  const patterns = patternColumns(s.patterns);
  const tripRowStart = new Uint32Array(s.tripPattern.length + 1);
  s.tripPattern.forEach(
    (p, t) =>
      (tripRowStart[t + 1] = tripRowStart[t] + patterns.patStart[p + 1] - patterns.patStart[p]),
  );
  assertFits(tripRowStart[s.tripPattern.length], U32_MAX, 'rows');
  const strings = encodeStrings(s.strings),
    tripIds = encodeStrings(s.tripIds);
  return {
    meta: Buffer.from(JSON.stringify(meta(s, db))),
    svcFlags: Uint8Array.from(s.flags),
    svcProvider: Uint16Array.from(s.svcProvider),
    svcStr: Uint32Array.from(s.svcStr),
    strOff: strings.off,
    strBlob: strings.blob,
    tripIdOff: tripIds.off,
    tripIdBlob: tripIds.blob,
    stopProvider: Uint16Array.from(s.stopProvider),
    stopStrId: Uint32Array.from(s.stopStrId),
    stopStrName: Uint32Array.from(s.stopStrName),
    stopLat: Float64Array.from(s.lat),
    stopLon: Float64Array.from(s.lon),
    routeProvider: Uint16Array.from(s.routeProvider),
    routeStrId: Uint32Array.from(s.routeStrId),
    routeStrName: Uint32Array.from(s.routeStrName),
    routeType: Int32Array.from(s.routeType),
    ...patterns,
    ...indexPatternTrips(s.tripPattern, s.tripFirstDep, s.patterns.length),
    tripPattern: Uint32Array.from(s.tripPattern),
    tripFirstDep: Int32Array.from(s.tripFirstDep),
    tripSvc: Uint16Array.from(s.tripSvc),
    tripRowStart,
    ...indexVisits(patterns.patStart, patterns.patRowStop, s.stopStrId.length),
    ...calendarColumns(db, { service: s.ids.services, stop: s.ids.stops }),
  };
}

export function buildTimetableStore(db: Database.Database): Buffer {
  assertLittleEndian();
  const state = createState();
  for (const row of db.prepare(QUERY).iterate() as Iterable<SqlRow>) {
    addRow(state, row);
  }
  return serialize(toColumns(state, db));
}
