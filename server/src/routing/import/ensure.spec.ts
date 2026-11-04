import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, vi } from 'vitest';
import type { AccessBenchmarkOptions } from '../coverage/generate-access-metrics.ts';
import { fixture } from '../coverage/fixtures.test-utils.ts';
import { readStoreSha256 } from '../timetable-store/header.ts';
import { loadTimetableStore } from '../timetable-store/store.ts';
import { ensureData } from './ensure.ts';

// Stands in for the slow generator: writes a benchmarks file that parses and carries the store hash.
type Generate = (options: AccessBenchmarkOptions) => Promise<void>;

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

async function withDirectory(run: (directory: string) => Promise<void>) {
  const directory = await mkdtemp(join(tmpdir(), 'heat-map-ensure-'));
  try {
    await run(directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

function writeDatabase(directory: string, trips: string[] = ['p:t']) {
  const { db, addProvider, addStop, addTrip } = fixture(join(directory, 'gtfs.sqlite'));
  addProvider('p');
  addStop('p', 'p:a', 54.35, 18.65);
  trips.forEach((trip) => addTrip('p', trip, 'p:weekday', [['p:a', '08:00:00', '08:00:00']]));
  db.close();
}

test('imports only when sqlite is missing and leaves benchmarks to the import', async () => {
  await withDirectory(async (directory) => {
    const runImport = vi.fn<() => Promise<void>>(async () => {});
    const generate = vi.fn<Generate>(writeBenchmarks);
    await ensureData(directory, runImport, generate);
    expect(runImport).toHaveBeenCalledTimes(1);
    expect(generate).not.toHaveBeenCalled();
  });
});

test('builds the store and regenerates benchmarks when they are missing', async () => {
  await withDirectory(async (directory) => {
    const runImport = vi.fn<() => Promise<void>>(async () => {});
    const generate = vi.fn<Generate>(writeBenchmarks);
    writeDatabase(directory);
    await ensureData(directory, runImport, generate);
    expect(loadTimetableStore(readFileSync(join(directory, 'timetable.bin'))).rowCount).toBe(1);
    expect(generate).toHaveBeenCalledWith({
      storePath: join(directory, 'timetable.bin'),
      outputPath: join(directory, 'access-benchmarks.json'),
    });
    expect(generate).toHaveBeenCalledTimes(1);
  });
});

test('skips generation when the benchmarks match the store', async () => {
  await withDirectory(async (directory) => {
    const generate = vi.fn<Generate>(writeBenchmarks);
    writeDatabase(directory);
    await ensureData(
      directory,
      vi.fn<() => Promise<void>>(async () => {}),
      generate,
    );
    await ensureData(
      directory,
      vi.fn<() => Promise<void>>(async () => {}),
      generate,
    );
    expect(generate).toHaveBeenCalledTimes(1);
  });
});

test('regenerates benchmarks when they were built from another store', async () => {
  await withDirectory(async (directory) => {
    const generate = vi.fn<Generate>(writeBenchmarks);
    writeDatabase(directory);
    await ensureData(
      directory,
      vi.fn<() => Promise<void>>(async () => {}),
      generate,
    );
    writeFileSync(
      join(directory, 'access-benchmarks.json'),
      JSON.stringify({ storeSha256: 'other', minimumTransfer: 2, dates: {}, variants: [] }),
    );
    await ensureData(
      directory,
      vi.fn<() => Promise<void>>(async () => {}),
      generate,
    );
    expect(generate).toHaveBeenCalledTimes(2);
  });
});

test('regenerates benchmarks after the store is rebuilt from a changed database', async () => {
  await withDirectory(async (directory) => {
    const generate = vi.fn<Generate>(writeBenchmarks);
    writeDatabase(directory);
    await ensureData(
      directory,
      vi.fn<() => Promise<void>>(async () => {}),
      generate,
    );
    await rm(join(directory, 'gtfs.sqlite'));
    writeDatabase(directory, ['p:t', 'p:t2']);
    writeFileSync(join(directory, 'timetable.bin'), 'stale');
    await ensureData(
      directory,
      vi.fn<() => Promise<void>>(async () => {}),
      generate,
    );
    expect(loadTimetableStore(readFileSync(join(directory, 'timetable.bin'))).rowCount).toBe(2);
    expect(generate).toHaveBeenCalledTimes(2);
    expect(existsSync(join(directory, 'access-benchmarks.json'))).toBe(true);
  });
});
