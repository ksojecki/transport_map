import { writeFileSync } from 'node:fs';
import { access, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { expect, test, vi } from 'vitest';
import type { AccessBenchmarkOptions } from '../coverage/generate-access-metrics.ts';
import { readStoreSha256 } from '../timetable-store/header.ts';
import { loadTimetableStore } from '../timetable-store/store.ts';
import { main } from './setup.ts';

// Stands in for the slow generator so the spec never runs the real benchmarks.
async function writeBenchmarks({ storePath, outputPath }: AccessBenchmarkOptions) {
  writeFileSync(
    outputPath,
    JSON.stringify({
      storeSha256: readStoreSha256(storePath),
      minimumTransfer: 2,
      dates: { workday: '2026-10-28', sunday: '2026-11-01' },
      variants: [],
    }),
  );
}

test('imports the common date window and preserves the previous database on expiry', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'heat-map-import-'));
  const files = new Map<string, Map<string, string>>();
  try {
    const built = await Promise.all(
      ['gdansk', 'gdynia', 'skm', 'polregio'].map(async (provider) => {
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
          `route_id,service_id,trip_id\nroute,live,live-trip\nroute,old,old-trip\nroute,night,night-trip\n${provider === 'polregio' ? 'route,live,mixed-trip\nroute,live,mixed-trip:local-2\n' : ''}`,
        );
        await add(
          'stop_times',
          `trip_id,arrival_time,departure_time,stop_id,stop_sequence\nlive-trip,08:00:00,08:00:00,used,1\nold-trip,08:00:00,08:00:00,unused,1\nnight-trip,24:05:00,24:05:00,used,1\n${provider === 'polregio' ? 'mixed-trip,09:00:00,09:00:00,local-a,1\nmixed-trip,09:30:00,09:30:00,far,2\nmixed-trip,10:00:00,10:00:00,local-b,3\nmixed-trip,10:30:00,10:30:00,local-c,4\nmixed-trip:local-2,11:00:00,11:00:00,local-a,1\n' : ''}`,
        );
        await add('routes', 'route_id,route_type\nroute,3\nunused-route,3\n');
        await add(
          'stops',
          `stop_id,stop_lat,stop_lon\nused,54.35,18.65\nunused,54.36,18.66\n${provider === 'polregio' ? 'local-a,54.35,18.65\nfar,56,18\nlocal-b,54.36,18.66\nlocal-c,54.37,18.67\n' : ''}`,
        );
        return [provider, sources] as const;
      }),
    );
    for (const [provider, sources] of built) {
      files.set(provider, sources);
    }
    const generate = vi.fn<(options: AccessBenchmarkOptions) => Promise<void>>(writeBenchmarks);
    const options = {
      now: new Date('2026-10-24T12:00:00Z'),
      dataDirectory: directory,
      sourceFiles: files,
      generate,
    };
    await mkdir(join(directory, 'gtfs'));
    await writeFile(join(directory, 'gtfs', 'old.txt'), 'old extract');
    await main(options);
    expect(generate).toHaveBeenCalledTimes(1);
    const benchmarks = JSON.parse(
      await readFile(join(directory, 'access-benchmarks.json'), 'utf8'),
    );
    expect(benchmarks.storeSha256).toBe(readStoreSha256(join(directory, 'timetable.bin')));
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
      ).toBe(11);
      expect(
        (
          db.prepare('SELECT COUNT(*) AS count FROM stop_times').get() as {
            count: number;
          }
        ).count,
      ).toBe(12);
      const store = loadTimetableStore(await readFile(join(directory, 'timetable.bin')));
      expect(store.rowCount).toBe(12);
      expect(
        (
          db.prepare('SELECT COUNT(*) AS count FROM stops').get() as {
            count: number;
          }
        ).count,
      ).toBe(7);
      expect(
        db
          .prepare(
            `SELECT t.trip_id, GROUP_CONCAT(s.stop_id, ',') AS stops
             FROM stop_times s JOIN trips t ON t.provider=s.provider AND t.trip_id=s.trip_id
            WHERE s.provider='polregio' AND t.trip_id LIKE '%mixed-trip%'
             GROUP BY t.trip_id ORDER BY t.trip_id`,
          )
          .all(),
      ).toEqual([
        { trip_id: 'polregio:["mixed-trip",1]', stops: 'polregio:local-a' },
        {
          trip_id: 'polregio:["mixed-trip",2]',
          stops: 'polregio:local-b,polregio:local-c',
        },
        {
          trip_id: 'polregio:["mixed-trip:local-2",1]',
          stops: 'polregio:local-a',
        },
      ]);
      expect(
        (
          db
            .prepare(
              "SELECT COUNT(*) AS count FROM trips WHERE provider='gdansk' AND trip_id LIKE '%live-trip'",
            )
            .get() as { count: number }
        ).count,
      ).toBe(1);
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
    const storeBefore = await readFile(join(directory, 'timetable.bin'));
    await expect(main(options)).rejects.toThrow('coverage ends before today');
    expect(await readFile(join(directory, 'timetable.bin'))).toEqual(storeBefore);
    expect(generate).toHaveBeenCalledTimes(1);
    expect((await readdir(directory)).some((name) => name.startsWith('.setup-'))).toBe(false);
    const preserved = new Database(path, { readonly: true });
    try {
      expect(
        (
          preserved.prepare('SELECT COUNT(*) AS count FROM trips').get() as {
            count: number;
          }
        ).count,
      ).toBe(11);
    } finally {
      preserved.close();
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
