import type Database from 'better-sqlite3';
import { feeds, type SourceFiles } from './feeds.ts';
import { skipFeed } from './skip-feed.ts';
import { quote } from './schema.ts';

const WEEKDAYS = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
] as const;

export function serviceRunsOnDate(
  serviceId: string,
  calendar: Array<{ service_id: string }>,
  exceptions: Array<{ service_id: string; exception_type: string }>,
): boolean {
  const exception = exceptions.find((row) => row.service_id === serviceId)?.exception_type;
  return exception ? exception === '1' : calendar.some((row) => row.service_id === serviceId);
}

/** Import window start: the day before today in Warsaw, as YYYYMMDD. */
export function importWindow(now: Date) {
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Warsaw',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
    .format(now)
    .replaceAll('-', '');
  const yesterday = new Date(
    `${today.slice(0, 4)}-${today.slice(4, 6)}-${today.slice(6, 8)}T00:00:00Z`,
  );
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  return { today, windowStart: yesterday.toISOString().slice(0, 10).replaceAll('-', '') };
}

/** The last date the feed's calendars or feed_info mention. */
function feedEnd(db: Database.Database, id: string): string {
  const row = db
    .prepare(
      `SELECT MAX(end_date) AS calendar, (SELECT MAX(date) FROM calendar_dates WHERE provider=?) AS exception, (SELECT MAX(feed_end_date) FROM feed_info WHERE provider=?) AS feed FROM calendar WHERE provider=?`,
    )
    .get(id, id, id) as Record<string, string | null>;
  const ends = [row.calendar, row.exception, row.feed].filter((value): value is string =>
    Boolean(value),
  );
  if (ends.length === 0) {
    throw new Error(`${id} has no usable service end date`);
  }
  return ends.toSorted().at(-1)!;
}

/** Drops the optional feeds that have ended; expired required feeds fail in coverageCap. */
export function skipExpiredFeeds(db: Database.Database, sources: SourceFiles, today: string) {
  for (const feed of feeds.filter(({ id, optional }) => optional && sources.has(id))) {
    try {
      const end = feedEnd(db, feed.id);
      if (end < today) {
        throw new Error(`${feed.id} coverage ends before today (${end})`);
      }
    } catch (error) {
      skipFeed(feed, error, sources, db);
    }
  }
}

/** The earliest service end date of the required feeds; the import cannot cover beyond it. */
export function coverageCap(db: Database.Database, today: string): string {
  const cap = feeds
    .filter(({ optional }) => !optional)
    .map(({ id }) => feedEnd(db, id))
    .toSorted()[0];
  if (cap < today) {
    throw new Error(`GTFS coverage ends before today (${cap})`);
  }
  return cap;
}

function servicesOnDate(db: Database.Database, date: string, weekday: string, into: Set<string>) {
  for (const { id: provider } of feeds) {
    const exceptionRows = db
      .prepare('SELECT service_id, exception_type FROM calendar_dates WHERE provider=? AND date=?')
      .all(provider, date) as Array<{
      service_id: string;
      exception_type: string;
    }>;
    const calendarRows = db
      .prepare(
        `SELECT service_id FROM calendar WHERE provider=? AND start_date<=? AND end_date>=? AND ${quote(weekday)}='1'`,
      )
      .all(provider, date, date) as Array<{ service_id: string }>;
    for (const row of [...calendarRows, ...exceptionRows]) {
      if (serviceRunsOnDate(row.service_id, calendarRows, exceptionRows)) {
        into.add(`${provider}\0${row.service_id}`);
      }
    }
  }
}

/** Records the services that run on any day from the window start to the cap. */
export function markActiveServices(db: Database.Database, windowStart: string, cap: string) {
  const day = new Date(
    `${windowStart.slice(0, 4)}-${windowStart.slice(4, 6)}-${windowStart.slice(6, 8)}T00:00:00Z`,
  );
  const services = new Set<string>();
  for (
    ;
    day.toISOString().slice(0, 10).replaceAll('-', '') <= cap;
    day.setUTCDate(day.getUTCDate() + 1)
  ) {
    const date = day.toISOString().slice(0, 10).replaceAll('-', '');
    servicesOnDate(db, date, WEEKDAYS[day.getUTCDay()], services);
  }
  const addActive = db.prepare('INSERT INTO active_services VALUES (?, ?)');
  for (const value of services) {
    addActive.run(...value.split('\0'));
  }
}

/** Trims calendars and feed dates to the window and drops services that never run in it. */
export function pruneToWindow(db: Database.Database, windowStart: string, cap: string) {
  db.prepare(
    'DELETE FROM calendar WHERE end_date<? OR start_date>? OR NOT EXISTS (SELECT 1 FROM active_services a WHERE a.provider=calendar.provider AND a.service_id=calendar.service_id)',
  ).run(windowStart, cap);
  db.prepare('UPDATE calendar SET start_date=MAX(start_date, ?), end_date=MIN(end_date, ?)').run(
    windowStart,
    cap,
  );
  db.prepare(
    'DELETE FROM calendar_dates WHERE date<? OR date>? OR NOT EXISTS (SELECT 1 FROM active_services a WHERE a.provider=calendar_dates.provider AND a.service_id=calendar_dates.service_id)',
  ).run(windowStart, cap);
  db.prepare(
    'UPDATE feed_info SET feed_start_date=CASE WHEN feed_start_date<? THEN ? ELSE feed_start_date END, feed_end_date=CASE WHEN feed_end_date>? THEN ? ELSE feed_end_date END',
  ).run(windowStart, windowStart, cap, cap);
}
