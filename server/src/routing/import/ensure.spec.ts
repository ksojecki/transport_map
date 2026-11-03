import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, vi } from 'vitest';
import { fixture } from '../coverage/fixtures.test-utils.ts';
import { loadTimetableStore } from '../timetable-store/store.ts';
import { ensureData } from './ensure.ts';

test('builds only the store from an existing sqlite, imports when sqlite is missing', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'heat-map-ensure-'));
  try {
    const runImport = vi.fn<() => Promise<void>>(async () => {});
    await ensureData(directory, runImport);
    expect(runImport).toHaveBeenCalledTimes(1);

    const { db, addProvider, addStop, addTrip } = fixture(join(directory, 'gtfs.sqlite'));
    addProvider('p');
    addStop('p', 'p:a', 54.35, 18.65);
    addTrip('p', 'p:t', 'p:weekday', [['p:a', '08:00:00', '08:00:00']]);
    db.close();
    await ensureData(directory, runImport);
    expect(runImport).toHaveBeenCalledTimes(1);
    const store = join(directory, 'timetable.bin');
    expect(loadTimetableStore(readFileSync(store)).rowCount).toBe(1);

    await ensureData(directory, runImport);
    expect(existsSync(store)).toBe(true);
    expect(runImport).toHaveBeenCalledTimes(1);

    writeFileSync(store, 'stale');
    await ensureData(directory, runImport);
    expect(loadTimetableStore(readFileSync(store)).rowCount).toBe(1);
    expect(runImport).toHaveBeenCalledTimes(1);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
