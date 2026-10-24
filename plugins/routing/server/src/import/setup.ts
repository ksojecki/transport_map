// oxlint-disable max-depth, max-lines, max-lines-per-function, max-statements, complexity, no-await-in-loop, no-console -- Sequential staging, publishing, and rollback are importer guarantees.
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, mkdtemp, rename, rm } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pipeline } from 'node:stream/promises';
import Database from 'better-sqlite3';
import unzipper from 'unzipper';
import { namespaceId } from '../namespace-id.js';
import { createGtfsParser } from '../gtfs-csv.js';
import { resolveDataDirectory } from '../data-directory.js';

const feeds = [
  {
    id: 'gdansk',
    url: 'https://ckan.multimediagdansk.pl/dataset/c24aa637-3619-4dc2-a171-a23eec8f2172/resource/30e783e4-2bec-4a7d-bb22-ee3e3b26ca96/download/gtfsgoogle.zip',
  },
  { id: 'gdynia', url: 'http://api.zdiz.gdynia.pl/pt/gtfs.zip' },
  { id: 'skm', url: 'https://www.skm.pkp.pl/gtfs-mi-kpd.zip' },
  {
    id: 'polregio',
    url: 'https://transfer.polregio.pl/public/file/2xpjhbomseoindotgttcsg/GTFS.zip',
  },
] as const;

const columns = {
  stops: [
    'stop_id',
    'stop_code',
    'stop_name',
    'tts_stop_name',
    'stop_desc',
    'stop_lat',
    'stop_lon',
    'zone_id',
    'stop_url',
    'location_type',
    'parent_station',
    'stop_timezone',
    'wheelchair_boarding',
    'level_id',
    'platform_code',
  ],
  routes: [
    'route_id',
    'agency_id',
    'route_short_name',
    'route_long_name',
    'route_desc',
    'route_type',
    'route_url',
    'route_color',
    'route_text_color',
    'route_sort_order',
    'continuous_pickup',
    'continuous_drop_off',
  ],
  trips: [
    'route_id',
    'service_id',
    'trip_id',
    'trip_headsign',
    'trip_short_name',
    'direction_id',
    'block_id',
    'shape_id',
    'wheelchair_accessible',
    'bikes_allowed',
  ],
  stop_times: [
    'trip_id',
    'arrival_time',
    'departure_time',
    'stop_id',
    'stop_sequence',
    'stop_headsign',
    'pickup_type',
    'drop_off_type',
    'continuous_pickup',
    'continuous_drop_off',
    'shape_dist_traveled',
    'timepoint',
  ],
  calendar: [
    'service_id',
    'monday',
    'tuesday',
    'wednesday',
    'thursday',
    'friday',
    'saturday',
    'sunday',
    'start_date',
    'end_date',
  ],
  calendar_dates: ['service_id', 'date', 'exception_type'],
  feed_info: [
    'feed_publisher_name',
    'feed_publisher_url',
    'feed_lang',
    'default_lang',
    'feed_start_date',
    'feed_end_date',
    'feed_version',
    'feed_contact_email',
    'feed_contact_url',
  ],
} as const;

type TableName = keyof typeof columns;
export function serviceRunsOnDate(
  serviceId: string,
  calendar: Array<{ service_id: string }>,
  exceptions: Array<{ service_id: string; exception_type: string }>,
): boolean {
  const exception = exceptions.find((row) => row.service_id === serviceId)?.exception_type;
  return exception ? exception === '1' : calendar.some((row) => row.service_id === serviceId);
}
const requiredColumns: Partial<Record<TableName, string[]>> = {
  stops: ['stop_id'],
  routes: ['route_id', 'route_type'],
  trips: ['route_id', 'service_id', 'trip_id'],
  stop_times: ['trip_id', 'arrival_time', 'departure_time', 'stop_id', 'stop_sequence'],
  calendar: [
    'service_id',
    'monday',
    'tuesday',
    'wednesday',
    'thursday',
    'friday',
    'saturday',
    'sunday',
    'start_date',
    'end_date',
  ],
  calendar_dates: ['service_id', 'date', 'exception_type'],
};
const required = ['stops', 'routes', 'trips', 'stop_times'] as const;

function quote(value: string): string {
  return `"${value.replaceAll('"', '""')}"`;
}
async function download(url: string, path: string): Promise<void> {
  const response = await fetch(url, { signal: AbortSignal.timeout(180_000) });
  if (!response.ok || !response.body) {
    throw new Error(`Download failed (${response.status}) for ${url}`);
  }
  await pipeline(response.body, createWriteStream(path));
}

async function extract(zipPath: string, destination: string): Promise<Map<string, string>> {
  const archive = await unzipper.Open.file(zipPath);
  const files = new Map<string, string>();
  for (const entry of archive.files) {
    if (entry.type !== 'File') {
      continue;
    }
    const name = basename(entry.path.replaceAll('\\', '/')).toLowerCase();
    if (!name.endsWith('.txt')) {
      continue;
    }
    if (files.has(name)) {
      throw new Error(`Duplicate GTFS file: ${name}`);
    }
    const path = join(destination, name);
    files.set(name, path);
    await pipeline(entry.stream(), createWriteStream(path, { flags: 'wx' }));
  }
  return files;
}

async function publish(stage: string, target: string): Promise<void> {
  const backup = join(stage, 'previous');
  await mkdir(backup);
  const replacements = [[join(stage, 'gtfs.sqlite'), target] as const];
  const movedOld: string[] = [];
  const movedNew: string[] = [];
  try {
    for (let i = 0; i < replacements.length; i++) {
      const [, destination] = replacements[i];
      try {
        await rename(destination, join(backup, String(i)));
        movedOld[i] = join(backup, String(i));
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
          throw error;
        }
      }
    }
    for (let i = 0; i < replacements.length; i++) {
      const [source, destination] = replacements[i];
      await rename(source, destination);
      movedNew[i] = destination;
    }
  } catch (error) {
    for (const destination of movedNew.toReversed()) {
      await rm(destination, { recursive: true, force: true });
    }
    for (let i = 0; i < replacements.length; i++) {
      if (movedOld[i]) {
        await rename(movedOld[i], replacements[i][1]);
      }
    }
    throw error;
  }
}

export async function main(
  options: {
    now?: Date;
    dataDirectory?: string;
    sourceFiles?: Map<string, Map<string, string>>;
  } = {},
): Promise<void> {
  const dataDir = options.dataDirectory ?? resolveDataDirectory();
  const target = join(dataDir, 'gtfs.sqlite');
  const importStartedAt = options.now ?? new Date();
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Warsaw',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
    .format(importStartedAt)
    .replaceAll('-', '');
  const yesterday = new Date(
    `${today.slice(0, 4)}-${today.slice(4, 6)}-${today.slice(6, 8)}T00:00:00Z`,
  );
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  const windowStart = yesterday.toISOString().slice(0, 10).replaceAll('-', '');
  await mkdir(dataDir, { recursive: true });
  const stage = await mkdtemp(join(dataDir, '.setup-'));
  const stagedDb = join(stage, 'gtfs.sqlite');
  const db = new Database(stagedDb);
  try {
    await mkdir(join(stage, 'gtfs'), { recursive: true });
    db.pragma('journal_mode = DELETE');
    db.exec(
      'CREATE TABLE feeds (provider TEXT PRIMARY KEY, imported_at TEXT NOT NULL, feed_version TEXT)',
    );
    for (const table of Object.keys(columns) as TableName[]) {
      const fields = columns[table];
      const primary =
        table === 'stops'
          ? 'stop_id'
          : table === 'routes'
            ? 'route_id'
            : table === 'trips'
              ? 'trip_id'
              : table === 'calendar'
                ? 'service_id'
                : table === 'calendar_dates'
                  ? 'service_id, date'
                  : table === 'stop_times'
                    ? 'trip_id, stop_sequence'
                    : '';
      db.exec(
        `CREATE TABLE ${quote(table)} (provider TEXT NOT NULL, ${fields.map((field) => `${quote(field)} TEXT`).join(', ')}${primary ? `, PRIMARY KEY (provider, ${primary.split(', ').map(quote).join(', ')})` : ''})`,
      );
    }
    db.exec('CREATE INDEX stop_times_stop_idx ON stop_times(provider, stop_id)');
    db.exec('CREATE INDEX calendar_dates_date_idx ON calendar_dates(provider, date)');
    db.exec('CREATE INDEX calendar_range_idx ON calendar(provider, start_date, end_date)');
    db.exec(
      'CREATE INDEX stop_times_trip_sequence_idx ON stop_times(provider, trip_id, stop_sequence)',
    );
    db.exec('CREATE INDEX trips_service_idx ON trips(provider, service_id)');
    db.exec('CREATE INDEX stops_coordinates_idx ON stops(provider, stop_lat, stop_lon)');

    const availableByProvider = options.sourceFiles ?? new Map<string, Map<string, string>>();
    for (const feed of feeds) {
      let available = availableByProvider.get(feed.id);
      if (!available && !options.sourceFiles) {
        const zipPath = join(stage, `${feed.id}.zip`);
        await download(feed.url, zipPath);
        const feedDirectory = join(stage, 'gtfs', feed.id);
        await mkdir(feedDirectory, { recursive: true });
        available = await extract(zipPath, feedDirectory);
        availableByProvider.set(feed.id, available);
      }
      if (!available) {
        throw new Error(`${feed.id} has no source files`);
      }
      for (const table of required) {
        if (!available.has(`${table}.txt`)) {
          throw new Error(`${feed.id} is missing required ${table}.txt`);
        }
      }
      if (!available.has('calendar.txt') && !available.has('calendar_dates.txt')) {
        throw new Error(`${feed.id} has no calendar.txt or calendar_dates.txt`);
      }
    }
    const importTables = async (tables: TableName[], filtered: boolean) => {
      for (const feed of feeds) {
        const available = availableByProvider.get(feed.id)!;
        let feedVersion: string | null = null;
        const selectedTrip = db.prepare('SELECT 1 FROM trips WHERE provider=? AND trip_id=?');
        const selectedService = db.prepare(
          'SELECT 1 FROM active_services WHERE provider=? AND service_id=?',
        );
        const selectedRoute = db.prepare('SELECT 1 FROM trips WHERE provider=? AND route_id=?');
        const selectedStop = db.prepare('SELECT 1 FROM stop_times WHERE provider=? AND stop_id=?');
        for (const table of tables) {
          const entry = available.get(`${table}.txt`);
          if (!entry) {
            continue;
          }
          let headers: string[] = [];
          const parser = createReadStream(entry).pipe(
            createGtfsParser((header) => (headers = header)),
          );
          const insert = db.prepare(
            `INSERT INTO ${quote(table)} (provider, ${columns[table].map(quote).join(', ')}) VALUES (${['?', ...columns[table].map(() => '?')].join(', ')})`,
          );
          let count = 0;
          try {
            for await (const row of parser as AsyncIterable<Record<string, string>>) {
              if (
                filtered &&
                ((table === 'trips' &&
                  !selectedService.get(
                    feed.id,
                    namespaceId(row.service_id ?? '', 'service_id', feed.id),
                  )) ||
                  (table === 'stop_times' &&
                    !selectedTrip.get(
                      feed.id,
                      namespaceId(row.trip_id ?? '', 'trip_id', feed.id),
                    )) ||
                  (table === 'routes' &&
                    !selectedRoute.get(
                      feed.id,
                      namespaceId(row.route_id ?? '', 'route_id', feed.id),
                    )) ||
                  (table === 'stops' &&
                    !selectedStop.get(feed.id, namespaceId(row.stop_id ?? '', 'stop_id', feed.id))))
              ) {
                count++;
                continue;
              }
              const values = columns[table].map(
                (field) => namespaceId(row[field] ?? '', field, feed.id) || null,
              );
              insert.run(feed.id, ...values);
              if (table === 'feed_info' && row.feed_version) {
                feedVersion = row.feed_version;
              }
              count++;
            }
          } catch (error) {
            throw new Error(
              `${feed.id}/${table}.txt: ${error instanceof Error ? error.message : error}`,
              { cause: error },
            );
          }
          const missing = (requiredColumns[table] ?? []).filter(
            (field) => !headers.includes(field),
          );
          if (missing.length > 0) {
            throw new Error(`${feed.id} ${table}.txt is missing columns: ${missing.join(', ')}`);
          }
          if (count === 0 && (required as readonly string[]).includes(table)) {
            throw new Error(`${feed.id} has empty ${table}.txt`);
          }
        }
        if (!filtered) {
          db.prepare(
            'INSERT INTO feeds (provider, imported_at, feed_version) VALUES (?, ?, ?)',
          ).run(feed.id, importStartedAt.toISOString(), feedVersion);
        }
      }
    };
    db.exec(
      'CREATE TEMP TABLE active_services(provider TEXT, service_id TEXT, PRIMARY KEY(provider, service_id))',
    );
    db.exec('BEGIN');
    try {
      await importTables(['calendar', 'calendar_dates', 'feed_info'], false);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    const providerEnds = feeds.map(({ id }) => {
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
    });
    const cap = providerEnds.toSorted()[0];
    if (cap < today) {
      throw new Error(`GTFS coverage ends before today (${cap})`);
    }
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
      const weekday = [
        'sunday',
        'monday',
        'tuesday',
        'wednesday',
        'thursday',
        'friday',
        'saturday',
      ][day.getUTCDay()];
      for (const { id: provider } of feeds) {
        const exceptionRows = db
          .prepare(
            'SELECT service_id, exception_type FROM calendar_dates WHERE provider=? AND date=?',
          )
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
            services.add(`${provider}\0${row.service_id}`);
          }
        }
      }
    }
    const addActive = db.prepare('INSERT INTO active_services VALUES (?, ?)');
    for (const value of services) {
      addActive.run(...value.split('\0'));
    }
    db.exec('BEGIN');
    try {
      await importTables(['trips', 'stop_times', 'routes', 'stops'], true);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    db.exec('BEGIN');
    try {
      db.prepare(
        'DELETE FROM calendar WHERE end_date<? OR start_date>? OR NOT EXISTS (SELECT 1 FROM active_services a WHERE a.provider=calendar.provider AND a.service_id=calendar.service_id)',
      ).run(windowStart, cap);
      db.prepare(
        'UPDATE calendar SET start_date=MAX(start_date, ?), end_date=MIN(end_date, ?)',
      ).run(windowStart, cap);
      db.prepare(
        'DELETE FROM calendar_dates WHERE date<? OR date>? OR NOT EXISTS (SELECT 1 FROM active_services a WHERE a.provider=calendar_dates.provider AND a.service_id=calendar_dates.service_id)',
      ).run(windowStart, cap);
      db.prepare(
        'UPDATE feed_info SET feed_start_date=CASE WHEN feed_start_date<? THEN ? ELSE feed_start_date END, feed_end_date=CASE WHEN feed_end_date>? THEN ? ELSE feed_end_date END',
      ).run(windowStart, windowStart, cap, cap);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    db.close();
    await publish(stage, target);
    await rm(join(dataDir, 'gtfs'), { recursive: true, force: true });
    console.log(`Imported ${feeds.length} GTFS feeds into ${target}`);
  } finally {
    if (db.open) {
      db.close();
    }
    await rm(stage, { recursive: true, force: true });
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
