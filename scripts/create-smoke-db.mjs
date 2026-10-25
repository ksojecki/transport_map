import { mkdir, rm } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const [output] = process.argv.slice(2);
if (!output || process.argv.length !== 3) {
  process.stderr.write('Usage: node create-smoke-db.mjs <output-path>\n');
  process.exit(1);
}

const path = resolve(output);
await mkdir(dirname(path), { recursive: true });
await rm(path, { force: true });

const db = new DatabaseSync(path);
try {
  // shortcut: availability-only smoke data; extend the fixture when testing coverage routes.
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
    INSERT INTO feeds VALUES ('smoke');
    INSERT INTO calendar VALUES ('smoke', 'weekday', '1', '1', '1', '1', '1', '1', '1', '20261025', '20261026');
    INSERT INTO routes VALUES ('smoke', 'route', 'R', 3);
    INSERT INTO trips VALUES ('smoke', 'trip', 'route', 'weekday');
  `);
} finally {
  db.close();
}
