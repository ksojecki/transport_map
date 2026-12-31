import { access, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AccessBenchmarkOptions } from '../coverage/generate-access-metrics.ts';
import { readStoreSha256 } from '../timetable-store/header.ts';
import { loadTimetableStore } from '../timetable-store/store.ts';
import { feeds } from './feeds.ts';
import {
  assertSkipped,
  calendarHeader,
  feedTables,
  now,
  required,
  rowCounts,
  withDirectory,
  writeBenchmarks,
  writeSources,
  zipArchive,
} from './setup.fixtures.test-utils.ts';
import { main } from './setup.ts';
import { logger, skipFeed } from './skip-feed.ts';

function urlOf(id: string) {
  return feeds.find((feed) => feed.id === id)!.url;
}

describe('GTFS import', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('imports the common date window and preserves the previous database on expiry', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'heat-map-import-'));
    try {
      const files = await writeSources(directory, ['gdansk', 'gdynia', 'skm', 'polregio']);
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
            stops: 'polregio:local-b,polregio:chojnice',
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

  it('skips feeds that fail to download and reads a BOM feed with only calendar_dates', async () => {
    await withDirectory(async (directory) => {
      const bytow = feedTables('gdansk');
      const bom = Object.fromEntries(
        Object.entries(bytow).map(([name, content]) => [name, `\uFEFF${content}`]),
      );
      const archives = new Map(
        feeds
          .filter(({ optional }) => !optional)
          .map(({ id, url }) => [url, zipArchive(feedTables(id))]),
      );
      archives.set(urlOf('slupsk'), Buffer.from('<html>not an archive</html>'));
      archives.set(urlOf('bytow'), zipArchive(bom));
      vi.stubGlobal('fetch', async (url: string) => {
        if (url === urlOf('tczew')) {
          throw new TypeError('fetch failed');
        }
        const archive = archives.get(url);
        return archive ? new Response(new Uint8Array(archive)) : new Response('', { status: 404 });
      });
      const warn = vi.spyOn(logger, 'warn');
      await main({ now, dataDirectory: directory, generate: writeBenchmarks });
      expect(warn.mock.calls.map(([context]) => (context as { feed: string }).feed)).toEqual([
        'wejherowo',
        'slupsk',
        'tczew',
      ]);
      assertSkipped(directory, 'wejherowo');
      assertSkipped(directory, 'slupsk');
      assertSkipped(directory, 'tczew');
      expect(rowCounts(directory, 'bytow')).toMatchObject({
        calendar: 0,
        calendar_dates: 3,
        feeds: 1,
        stop_times: 2,
        stops: 1,
      });
    });
  });

  it('reads the archives from TRANSPORT_HEAT_MAP_FEEDS_DIR without downloading', async () => {
    await withDirectory(async (directory) => {
      const feedsDirectory = join(directory, 'feeds');
      await mkdir(feedsDirectory);
      await Promise.all(
        required.map((id) =>
          writeFile(join(feedsDirectory, `${id}.zip`), zipArchive(feedTables(id))),
        ),
      );
      const fetchMock = vi.fn<typeof fetch>();
      vi.stubGlobal('fetch', fetchMock);
      vi.stubEnv('TRANSPORT_HEAT_MAP_FEEDS_DIR', feedsDirectory);
      const warn = vi.spyOn(logger, 'warn');
      await main({ now, dataDirectory: directory, generate: writeBenchmarks });
      expect(fetchMock).not.toHaveBeenCalled();
      expect(warn).toHaveBeenCalledWith(
        { feed: 'tczew', reason: expect.stringContaining('ENOENT') },
        expect.stringContaining('Skipping optional feed tczew'),
      );
      assertSkipped(directory, 'tczew');
      expect(rowCounts(directory, 'gdynia').trips).toBeGreaterThan(0);
    });
  });

  it.each([
    ['lacks a required table', { 'routes.txt': undefined }, 'missing required routes.txt'],
    ['lacks a required column', { 'stops.txt': 'name\nused\n' }, 'missing columns: stop_id'],
    ['has a malformed row', { 'stops.txt': 'stop_id,stop_lat\nused\n' }, 'tczew/stops.txt'],
    ['has a duplicate key', { 'stops.txt': 'stop_id\nused\nused\n' }, 'UNIQUE constraint failed'],
    [
      'is expired',
      { 'calendar.txt': `${calendarHeader}live,1,1,1,1,1,1,1,20261001,20261023\n` },
      'coverage ends before today (20261023)',
    ],
  ])('skips an optional feed that %s', async (_case, change, reason) => {
    await withDirectory(async (directory) => {
      const sourceFiles = await writeSources(directory, [...required, 'tczew'], { tczew: change });
      const warn = vi.spyOn(logger, 'warn');
      await main({ now, dataDirectory: directory, sourceFiles, generate: writeBenchmarks });
      expect(warn).toHaveBeenCalledWith(
        { feed: 'tczew', reason: expect.stringContaining(reason) },
        expect.stringContaining('Skipping optional feed tczew'),
      );
      assertSkipped(directory, 'tczew');
      expect(rowCounts(directory, 'gdynia').trips).toBeGreaterThan(0);
      expect(sourceFiles.has('tczew')).toBe(true);
    });
  });

  it('keeps the old data when a required feed is invalid', async () => {
    await withDirectory(async (directory) => {
      const options = { now, dataDirectory: directory, generate: writeBenchmarks };
      await main({ ...options, sourceFiles: await writeSources(directory, required) });
      const before = await readFile(join(directory, 'timetable.bin'));
      const sourceFiles = await writeSources(directory, required, {
        skm: { 'stops.txt': 'stop_id,stop_lat\nused\n' },
      });
      await expect(main({ ...options, sourceFiles })).rejects.toThrow('skm/stops.txt');
      expect(await readFile(join(directory, 'timetable.bin'))).toEqual(before);
    });
  });

  it('takes the date cap from required feeds only', async () => {
    await withDirectory(async (directory) => {
      const sourceFiles = await writeSources(directory, [...required, 'tczew'], {
        tczew: { 'calendar.txt': `${calendarHeader}live,1,1,1,1,1,1,1,20261024,20261024\n` },
      });
      await main({ now, dataDirectory: directory, sourceFiles, generate: writeBenchmarks });
      const db = new Database(join(directory, 'gtfs.sqlite'), { readonly: true });
      try {
        expect(db.prepare('SELECT MAX(end_date) AS date FROM calendar').get()).toEqual({
          date: '20261026',
        });
      } finally {
        db.close();
      }
      expect(rowCounts(directory, 'tczew').trips).toBe(1);
    });
  });

  it('does not treat a failure of the build machine as a bad feed', () => {
    const tczew = feeds.find((feed) => feed.id === 'tczew')!;
    const full = Object.assign(new Error('disk is full'), { code: 'SQLITE_FULL' });
    const wrapped = new Error('tczew/stops.txt', { cause: full });
    expect(() => skipFeed(tczew, wrapped, new Map())).toThrow(wrapped);
  });
});
