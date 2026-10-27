import { mkdir, rename, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { buildTimetableStore } from '../server/src/routing/timetable-store-build.ts';

const [output] = process.argv.slice(2);
if (!output || process.argv.length !== 3) {
  process.stderr.write('Usage: node create-smoke-db.mjs <timetable.bin-path>\n');
  process.exit(1);
}

const path = resolve(output);
await mkdir(dirname(path), { recursive: true });

// The runtime reads only timetable.bin, so the synthetic feed lives in memory and is built with the
// project's own store builder (node:sqlite matches the better-sqlite3 calls it uses).
const db = new DatabaseSync(':memory:');
try {
  db.exec(`
    CREATE TABLE feeds (provider TEXT);
    CREATE TABLE calendar (
      provider TEXT, service_id TEXT, monday TEXT, tuesday TEXT, wednesday TEXT,
      thursday TEXT, friday TEXT, saturday TEXT, sunday TEXT, start_date TEXT, end_date TEXT
    );
    CREATE TABLE calendar_dates (provider TEXT, service_id TEXT, date TEXT, exception_type TEXT);
    CREATE TABLE routes (provider TEXT, route_id TEXT, route_short_name TEXT, route_type INTEGER,
      PRIMARY KEY (provider, route_id));
    CREATE TABLE trips (provider TEXT, trip_id TEXT, route_id TEXT, service_id TEXT);
    CREATE TABLE stops (provider TEXT, stop_id TEXT, stop_name TEXT, stop_lat TEXT, stop_lon TEXT);
    CREATE TABLE stop_times (provider TEXT, trip_id TEXT, stop_id TEXT, arrival_time TEXT,
      departure_time TEXT, stop_sequence TEXT, pickup_type TEXT, drop_off_type TEXT);
    INSERT INTO feeds VALUES ('smoke');
    INSERT INTO calendar VALUES ('smoke', 'weekday', '1', '1', '1', '1', '1', '1', '1', '20261025', '20261026');
    INSERT INTO routes VALUES ('smoke', 'route', 'R', 3);
    INSERT INTO trips VALUES ('smoke', 'trip', 'route', 'weekday');
    INSERT INTO stops VALUES ('smoke', 'a', 'A', '54.35', '18.65'), ('smoke', 'b', 'B', '54.36', '18.66');
    INSERT INTO stop_times VALUES ('smoke', 'trip', 'a', '08:00:00', '08:00:00', '1', '0', '0'),
      ('smoke', 'trip', 'b', '08:10:00', '08:10:00', '2', '0', '0');
  `);
  const temp = `${path}.tmp-${process.pid}`;
  await writeFile(temp, buildTimetableStore(db));
  await rename(temp, path);
} finally {
  db.close();
}
