// SQL for the calendar-derived summaries; run by the store builder and (until the SQLite path is
// removed) by routing.ts. Dates are raw YYYYMMDD strings in coverage and ISO strings in availability.
import type Database from 'better-sqlite3';

export type Bounds = { start: string | null; end: string | null };
export type ProviderBounds = Bounds & { provider: string };

export const nonRailRouteFilter =
  '(r.route_type IS NULL OR (CAST(r.route_type AS INTEGER) NOT IN (1,2) AND CAST(r.route_type AS INTEGER) NOT BETWEEN 100 AND 199 AND CAST(r.route_type AS INTEGER) NOT BETWEEN 400 AND 499))';
const formatServiceDate = (value: string | null) =>
  value?.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3') ?? null;
export const feedProviders = (db: Database.Database) =>
  (db.prepare('SELECT provider FROM feeds').all() as Array<{ provider: string }>).map(
    (row) => row.provider,
  );

export function queryAvailability(db: Database.Database, includeRail: boolean): Bounds {
  const routeFilter = includeRail ? '1=1' : nonRailRouteFilter;
  const getBounds = db.prepare(`
    WITH RECURSIVE dates(provider,service_id,date,end_date,monday,tuesday,wednesday,thursday,friday,saturday,sunday) AS (
      SELECT provider,service_id,date(substr(start_date,1,4)||'-'||substr(start_date,5,2)||'-'||substr(start_date,7,2)),
        date(substr(end_date,1,4)||'-'||substr(end_date,5,2)||'-'||substr(end_date,7,2)),
        monday,tuesday,wednesday,thursday,friday,saturday,sunday
      FROM calendar WHERE provider=?
      UNION ALL
      SELECT provider,service_id,date(date,'+1 day'),end_date,monday,tuesday,wednesday,thursday,friday,saturday,sunday
      FROM dates WHERE date<end_date
    ), candidates(date) AS (
      SELECT d.date FROM dates d
      WHERE CASE strftime('%w',d.date) WHEN '0' THEN sunday WHEN '1' THEN monday WHEN '2' THEN tuesday
        WHEN '3' THEN wednesday WHEN '4' THEN thursday WHEN '5' THEN friday ELSE saturday END='1'
        AND NOT EXISTS (SELECT 1 FROM calendar_dates x WHERE x.provider=d.provider AND x.service_id=d.service_id
          AND x.date=replace(d.date,'-','') AND x.exception_type='2')
        AND EXISTS (SELECT 1 FROM trips t JOIN routes r ON r.provider=t.provider AND r.route_id=t.route_id
          WHERE t.provider=d.provider AND t.service_id=d.service_id
            AND ${routeFilter})
      UNION ALL
      SELECT substr(x.date,1,4)||'-'||substr(x.date,5,2)||'-'||substr(x.date,7,2) FROM calendar_dates x
      WHERE x.provider=? AND x.exception_type='1'
        AND EXISTS (SELECT 1 FROM trips t JOIN routes r ON r.provider=t.provider AND r.route_id=t.route_id
          WHERE t.provider=x.provider AND t.service_id=x.service_id
            AND ${routeFilter})
    ) SELECT MIN(date) AS start, MAX(date) AS end FROM candidates
  `);
  const bounds = feedProviders(db).map((provider) => getBounds.get(provider, provider) as Bounds);
  const start =
      bounds
        .map((b) => b.start)
        .filter((value): value is string => Boolean(value))
        .toSorted()[0] ?? null,
    end =
      bounds
        .map((b) => b.end)
        .filter((value): value is string => Boolean(value))
        .toSorted()
        .at(-1) ?? null;
  return { start: formatServiceDate(start), end: formatServiceDate(end) };
}

export function queryCoverageBounds(db: Database.Database, includeRail: boolean): ProviderBounds[] {
  const routeFilter = includeRail ? '1=1' : nonRailRouteFilter;
  return feedProviders(db).map((provider) => {
    const row = db
      .prepare(
        `SELECT MIN(c.start_date) AS start, MAX(c.end_date) AS end FROM calendar c WHERE provider=? AND EXISTS (SELECT 1 FROM trips t JOIN routes r ON r.provider=t.provider AND r.route_id=t.route_id WHERE t.provider=c.provider AND t.service_id=c.service_id AND ${routeFilter})`,
      )
      .get(provider) as Bounds;
    const exceptions = db
      .prepare(
        `SELECT MIN(c.date) AS start, MAX(c.date) AS end FROM calendar_dates c WHERE provider=? AND EXISTS (SELECT 1 FROM trips t JOIN routes r ON r.provider=t.provider AND r.route_id=t.route_id WHERE t.provider=c.provider AND t.service_id=c.service_id AND ${routeFilter})`,
      )
      .get(provider) as Bounds;
    const starts = [row.start, exceptions.start].filter((value): value is string => Boolean(value));
    const ends = [row.end, exceptions.end].filter((value): value is string => Boolean(value));
    return {
      provider,
      start: starts.length > 0 ? starts.toSorted()[0] : null,
      end: ends.length > 0 ? ends.toSorted().at(-1)! : null,
    };
  });
}
