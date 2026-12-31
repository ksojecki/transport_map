import { writeFileSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32 } from 'node:zlib';
import Database from 'better-sqlite3';
import { expect } from 'vitest';
import type { AccessBenchmarkOptions } from '../coverage/generate-access-metrics.ts';
import { readStoreSha256 } from '../timetable-store/header.ts';

// Stands in for the slow generator so the spec never runs the real benchmarks.
export async function writeBenchmarks({ storePath, outputPath }: AccessBenchmarkOptions) {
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

export const calendarHeader =
  'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\n';

/** The GTFS tables of one small feed, by file name. */
export function feedTables(provider: string): Record<string, string> {
  const polregio = provider === 'polregio';
  return {
    ...(provider === 'gdansk'
      ? {
          'calendar_dates.txt':
            'service_id,date,exception_type\nlive,20261024,1\nlive,20261026,1\nnight,20261023,1\nold,20261022,1\n',
        }
      : {
          'calendar.txt': `${calendarHeader}live,1,1,1,1,1,1,1,20261024,20261030\nold,1,1,1,1,1,1,1,20261001,20261022\nnight,1,1,1,1,1,1,1,20261023,20261023\n`,
        }),
    'trips.txt': `route_id,service_id,trip_id\nroute,live,live-trip\nroute,old,old-trip\nroute,night,night-trip\n${polregio ? 'route,live,mixed-trip\nroute,live,mixed-trip:local-2\n' : ''}`,
    'stop_times.txt': `trip_id,arrival_time,departure_time,stop_id,stop_sequence\nlive-trip,08:00:00,08:00:00,used,1\nold-trip,08:00:00,08:00:00,unused,1\nnight-trip,24:05:00,24:05:00,used,1\n${polregio ? 'mixed-trip,09:00:00,09:00:00,local-a,1\nmixed-trip,09:30:00,09:30:00,far,2\nmixed-trip,10:00:00,10:00:00,local-b,3\nmixed-trip,10:30:00,10:30:00,chojnice,4\nmixed-trip:local-2,11:00:00,11:00:00,local-a,1\n' : ''}`,
    'routes.txt': 'route_id,route_type\nroute,3\nunused-route,3\n',
    'stops.txt': `stop_id,stop_lat,stop_lon\nused,54.35,18.65\nunused,54.36,18.66\n${polregio ? 'local-a,54.35,18.65\nfar,56,18\nlocal-b,54.36,18.66\nchojnice,53.69,17.56\n' : ''}`,
  };
}

export async function writeSources(
  directory: string,
  providers: string[],
  changes: Record<string, Record<string, string | undefined>> = {},
) {
  const files = new Map<string, Map<string, string>>();
  await Promise.all(
    providers.map(async (provider) => {
      const sources = new Map<string, string>();
      files.set(provider, sources);
      const tables = { ...feedTables(provider), ...changes[provider] };
      await Promise.all(
        Object.entries(tables).map(async ([name, content]) => {
          if (content !== undefined) {
            const path = join(directory, `${provider}-${name}`);
            await writeFile(path, content);
            sources.set(name, path);
          }
        }),
      );
    }),
  );
  return files;
}

/** An uncompressed zip archive, enough for the importer to extract. */
export function zipArchive(tables: Record<string, string>): Buffer {
  const locals: Buffer[] = [];
  const directory: Buffer[] = [];
  let offset = 0;
  for (const [name, content] of Object.entries(tables)) {
    const data = Buffer.from(content);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt32LE(crc32(data), 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    local.copy(entry, 16, 14, 28);
    entry.writeUInt32LE(offset, 42);
    locals.push(local, Buffer.from(name), data);
    directory.push(entry, Buffer.from(name));
    offset += local.length + name.length + data.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(directory.length / 2, 8);
  end.writeUInt16LE(directory.length / 2, 10);
  end.writeUInt32LE(Buffer.concat(directory).length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, ...directory, end]);
}

export const required = ['gdansk', 'gdynia', 'skm', 'polregio'];
export const now = new Date('2026-10-24T12:00:00Z');

export async function withDirectory(run: (directory: string) => Promise<void>) {
  const directory = await mkdtemp(join(tmpdir(), 'heat-map-import-'));
  try {
    await run(directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

/** Rows of one provider in every table of the imported database. */
export function rowCounts(directory: string, provider: string): Record<string, number> {
  const db = new Database(join(directory, 'gtfs.sqlite'), { readonly: true });
  try {
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as Array<{
      name: string;
    }>;
    return Object.fromEntries(
      tables.map(({ name }) => {
        const row = db
          .prepare(`SELECT COUNT(*) AS count FROM "${name}" WHERE provider=?`)
          .get(provider) as { count: number };
        return [name, row.count];
      }),
    );
  } finally {
    db.close();
  }
}

export function assertSkipped(directory: string, provider: string) {
  const counts = rowCounts(directory, provider);
  expect(Object.keys(counts).length).toBe(8);
  expect(Object.values(counts).every((count) => count === 0)).toBe(true);
}
