import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { publish } from './publish.ts';

test('swaps the database, store and benchmarks together', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'heat-map-publish-'));
  try {
    const stage = join(directory, 'stage');
    const data = join(directory, 'data');
    await mkdir(stage);
    await mkdir(data);
    await Promise.all(
      ['gtfs.sqlite', 'timetable.bin', 'access-benchmarks.json'].flatMap((name) => [
        writeFile(join(stage, name), `new ${name}`),
        writeFile(join(data, name), `old ${name}`),
      ]),
    );
    await publish(
      stage,
      join(data, 'gtfs.sqlite'),
      join(data, 'timetable.bin'),
      join(data, 'access-benchmarks.json'),
    );
    expect(await readFile(join(data, 'access-benchmarks.json'), 'utf8')).toBe(
      'new access-benchmarks.json',
    );
    expect(await readFile(join(data, 'timetable.bin'), 'utf8')).toBe('new timetable.bin');
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('restores all previous files when the benchmarks are missing from the stage', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'heat-map-publish-'));
  try {
    const stage = join(directory, 'stage');
    const data = join(directory, 'data');
    await mkdir(stage);
    await mkdir(data);
    await Promise.all([
      writeFile(join(stage, 'gtfs.sqlite'), 'new gtfs.sqlite'),
      writeFile(join(stage, 'timetable.bin'), 'new timetable.bin'),
      ...['gtfs.sqlite', 'timetable.bin', 'access-benchmarks.json'].map((name) =>
        writeFile(join(data, name), `old ${name}`),
      ),
    ]);
    await expect(
      publish(
        stage,
        join(data, 'gtfs.sqlite'),
        join(data, 'timetable.bin'),
        join(data, 'access-benchmarks.json'),
      ),
    ).rejects.toThrow(/ENOENT/);
    expect(await readFile(join(data, 'gtfs.sqlite'), 'utf8')).toBe('old gtfs.sqlite');
    expect(await readFile(join(data, 'timetable.bin'), 'utf8')).toBe('old timetable.bin');
    expect(await readFile(join(data, 'access-benchmarks.json'), 'utf8')).toBe(
      'old access-benchmarks.json',
    );
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
