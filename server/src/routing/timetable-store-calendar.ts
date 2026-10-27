// Builds the calendar, calendar_dates and stop-grid columns from SQLite, and answers activeServices.
import type Database from 'better-sqlite3';
import { feedProviders } from './calendar-bounds.ts';
import { key, type Columns } from './timetable-store-format.ts';

type CalendarColumns = Pick<
  Columns,
  'stopGrid' | 'calService' | 'calStart' | 'calEnd' | 'calDays' | 'cdService' | 'cdDate' | 'cdType'
>;
type Lookups = { service: Map<string, number>; stop: Map<string, number> };
// Only the string types '1' and '2' count, like the SQL's comparisons.
const TYPES: Record<string, number> = { '1': 1, '2': 2 };
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
// shortcut: dates that are not exactly 8 digits are dropped, where the SQL compared raw strings; GTFS forbids them.
const parseDate = (value: string) => (/^\d{8}$/.test(value) ? Number(value) : -1);

// Same order and filter as the stops-grid scan in routing.ts: plain `stops` order, Number() coordinates.
function stopGrid(db: Database.Database, stop: Map<string, number>): Uint32Array {
  const order: number[] = [];
  const rows = db
    .prepare('SELECT provider,stop_id,stop_lat,stop_lon FROM stops')
    .iterate() as Iterable<{
    provider: string;
    stop_id: string;
    stop_lat: string;
    stop_lon: string;
  }>;
  for (const r of rows) {
    const index = stop.get(key(r.provider, r.stop_id));
    if (
      index !== undefined &&
      Number.isFinite(Number(r.stop_lat)) &&
      Number.isFinite(Number(r.stop_lon))
    ) {
      order.push(index);
    }
  }
  return Uint32Array.from(order);
}
type CalRow = [service: number, start: number, end: number, days: number];
type CdRow = [service: number, date: number, type: number];
const rowsOf = (db: Database.Database, sql: string) =>
  db.prepare(sql).iterate() as Iterable<Record<string, string>>;
function calendarRows(db: Database.Database, feeds: Set<string>, service: Map<string, number>) {
  const out: CalRow[] = [];
  for (const r of rowsOf(db, 'SELECT * FROM calendar')) {
    const index = service.get(key(r.provider, r.service_id)),
      start = parseDate(r.start_date),
      end = parseDate(r.end_date);
    if (index !== undefined && feeds.has(r.provider) && start >= 0 && end >= 0) {
      out.push([
        index,
        start,
        end,
        DAYS.reduce((bits, d, i) => bits | (r[d] === '1' ? 1 << i : 0), 0),
      ]);
    }
  }
  return out;
}
function exceptionRows(db: Database.Database, feeds: Set<string>, service: Map<string, number>) {
  const out: CdRow[] = [];
  const sql = 'SELECT provider,service_id,date,exception_type FROM calendar_dates';
  for (const r of rowsOf(db, sql)) {
    const index = service.get(key(r.provider, r.service_id)),
      date = parseDate(r.date);
    if (index !== undefined && feeds.has(r.provider) && date >= 0 && TYPES[r.exception_type]) {
      out.push([index, date, TYPES[r.exception_type]]);
    }
  }
  return out;
}
export function calendarColumns(db: Database.Database, lookups: Lookups): CalendarColumns {
  const feeds = new Set(feedProviders(db));
  const cal = calendarRows(db, feeds, lookups.service),
    cd = exceptionRows(db, feeds, lookups.service);
  return {
    stopGrid: stopGrid(db, lookups.stop),
    calService: Uint16Array.from(cal, (r) => r[0]),
    calStart: Uint32Array.from(cal, (r) => r[1]),
    calEnd: Uint32Array.from(cal, (r) => r[2]),
    calDays: Uint8Array.from(cal, (r) => r[3]),
    cdService: Uint16Array.from(cd, (r) => r[0]),
    cdDate: Uint32Array.from(cd, (r) => r[1]),
    cdType: Uint8Array.from(cd, (r) => r[2]),
  };
}

// Equivalent of routing.ts activeServices() for every feed provider at once (a service belongs to one
// provider, so the per-provider sets are disjoint): calendar rows with start <= date <= end and the
// weekday column = '1', then calendar_dates for that date applied in table order (1 adds, 2 removes).
export function activeServiceIndices(col: CalendarColumns, date: number): Set<number> {
  const y = Math.floor(date / 10000),
    m = Math.floor(date / 100) % 100,
    bit = 1 << new Date(Date.UTC(y, m - 1, date % 100)).getUTCDay();
  const active = new Set<number>();
  for (let i = 0; i < col.calService.length; i++) {
    if (col.calStart[i] <= date && col.calEnd[i] >= date && (col.calDays[i] & bit) !== 0) {
      active.add(col.calService[i]);
    }
  }
  for (let i = 0; i < col.cdService.length; i++) {
    if (col.cdDate[i] === date) {
      if (col.cdType[i] === 1) {
        active.add(col.cdService[i]);
      } else {
        active.delete(col.cdService[i]);
      }
    }
  }
  return active;
}
