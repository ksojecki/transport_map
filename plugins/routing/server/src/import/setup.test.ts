// oxlint-disable no-await-in-loop -- Fixture files are written in provider order.
import { access, mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { expect, test } from 'vitest';
import { main } from './setup.js';

test('imports the common date window and preserves the previous database on expiry', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'heat-map-import-'));
  const files = new Map<string, Map<string, string>>();
  try {
    for (const provider of ['gdansk', 'gdynia', 'skm', 'polregio']) {
      const sources = new Map<string, string>();
      const add = async (name: string, content: string) => {
        const path = join(directory, `${provider}-${name}`);
        await writeFile(path, content);
        sources.set(`${name}.txt`, path);
      };
      if (provider === 'gdansk') {
        await add(
          'calendar_dates',
          'service_id,date,exception_type\nlive,20261024,1\nlive,20261026,1\nnight,20261023,1\nold,20261022,1\n',
        );
      } else {
        await add(
          'calendar',
          'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\nlive,1,1,1,1,1,1,1,20261024,20261030\nold,1,1,1,1,1,1,1,20261001,20261022\nnight,1,1,1,1,1,1,1,20261023,20261023\n',
        );
      }
      await add(
        'trips',
        'route_id,service_id,trip_id\nroute,live,live-trip\nroute,old,old-trip\nroute,night,night-trip\n',
      );
      await add(
        'stop_times',
        'trip_id,arrival_time,departure_time,stop_id,stop_sequence\nlive-trip,08:00:00,08:00:00,used,1\nold-trip,08:00:00,08:00:00,unused,1\nnight-trip,24:05:00,24:05:00,used,1\n',
      );
      await add('routes', 'route_id,route_type\nroute,3\nunused-route,3\n');
      await add('stops', 'stop_id,stop_lat,stop_lon\nused,54.35,18.65\nunused,54.36,18.66\n');
      files.set(provider, sources);
    }
    const options = {
      now: new Date('2026-10-24T12:00:00Z'),
      dataDirectory: directory,
      sourceFiles: files,
    };
    await mkdir(join(directory, 'gtfs'));
    await writeFile(join(directory, 'gtfs', 'old.txt'), 'old extract');
    await main(options);
    await expect(access(join(directory, 'gtfs'))).rejects.toThrow(/ENOENT/);
    expect((await readdir(directory)).some((name) => name.startsWith('.setup-'))).toBe(false);
    const path = join(directory, 'gtfs.sqlite');
    const db = new Database(path, { readonly: true });
    try {
      expect(
        (
          db.prepare('SELECT COUNT(*) AS count FROM trips').get() as {
            count: number;
          }
        ).count,
      ).toBe(8);
      expect(
        (
          db.prepare('SELECT COUNT(*) AS count FROM stop_times').get() as {
            count: number;
          }
        ).count,
      ).toBe(8);
      expect(
        (
          db.prepare('SELECT COUNT(*) AS count FROM stops').get() as {
            count: number;
          }
        ).count,
      ).toBe(4);
      expect(
        (
          db
            .prepare("SELECT COUNT(*) AS count FROM routes WHERE route_id LIKE '%:unused-route'")
            .get() as {
            count: number;
          }
        ).count,
      ).toBe(0);
      expect(
        (
          db.prepare('SELECT MAX(end_date) AS date FROM calendar').get() as {
            date: string;
          }
        ).date,
      ).toBe('20261026');
      expect(
        (
          db
            .prepare("SELECT COUNT(*) AS count FROM calendar WHERE service_id LIKE '%:night'")
            .get() as { count: number }
        ).count,
      ).toBe(3);
    } finally {
      db.close();
    }
    await writeFile(
      files.get('gdansk')!.get('calendar_dates.txt')!,
      'service_id,date,exception_type\nlive,20261022,1\n',
    );
    await expect(main(options)).rejects.toThrow('coverage ends before today');
    const preserved = new Database(path, { readonly: true });
    try {
      expect(
        (
          preserved.prepare('SELECT COUNT(*) AS count FROM trips').get() as {
            count: number;
          }
        ).count,
      ).toBe(8);
    } finally {
      preserved.close();
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
