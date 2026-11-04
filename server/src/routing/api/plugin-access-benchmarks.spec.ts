import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Fastify from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { AccessBenchmarks, DayBenchmark } from '@ksojecki/transport-heat-map-shared';
import { routingPlugin } from './plugin.ts';
import { fixture } from '../coverage/fixtures.test-utils.ts';
import { buildTimetableStore } from '../timetable-store/store.ts';

let directory: string;

const district = {
  name: 'Wrzeszcz',
  city: 'Gdańsk',
  areaKm2: 4,
  districtsReached: 3,
  bestTime: '08:00',
};

const day: DayBenchmark = {
  districts: [district, { ...district, name: 'Oliwa', areaKm2: 2 }],
  best: district,
  average: { areaKm2: 3, districtsReached: 2 },
};

const benchmarks: AccessBenchmarks = {
  storeSha256: 'hash',
  minimumTransfer: 2,
  dates: { workday: '2026-11-04', sunday: '2026-11-08' },
  variants: [
    { journeyLimit: 30, walkMinutes: 10, includeTransfers: true, workday: day, sunday: day },
  ],
};

async function buildApp(benchmarkFile?: string) {
  const { db, addProvider, addStop } = fixture();
  addProvider('p');
  addStop('p', 'p:start', 54.35, 18.65);
  const storePath = join(directory, 'timetable.bin');
  writeFileSync(storePath, buildTimetableStore(db));
  db.close();
  if (benchmarkFile !== undefined) {
    writeFileSync(join(directory, 'access-benchmarks.json'), benchmarkFile);
  }
  const app = Fastify({ logger: false });
  await app.register(routingPlugin, { storePath });
  return app;
}

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'plugin-benchmarks-'));
});
afterEach(() => rmSync(directory, { recursive: true, force: true }));

describe('GET /api/access-benchmarks', () => {
  it('serves the slim view of the matching variant', async () => {
    const app = await buildApp(JSON.stringify(benchmarks));
    const response = await app.inject(
      '/api/access-benchmarks?journeyLimit=30&walkMinutes=10&includeTransfers=true',
    );
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      minimumTransfer: 2,
      dates: benchmarks.dates,
      journeyLimit: 30,
      walkMinutes: 10,
      includeTransfers: true,
      workday: { best: district, average: day.average, districtCount: 2 },
      sunday: { best: district, average: day.average, districtCount: 2 },
    });
    await app.close();
  });

  it('returns 404 when no variant matches', async () => {
    const app = await buildApp(JSON.stringify(benchmarks));
    const response = await app.inject(
      '/api/access-benchmarks?journeyLimit=60&walkMinutes=10&includeTransfers=true',
    );
    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({ error: 'No access benchmark for this variant' });
    await app.close();
  });

  it('returns 404 when the benchmarks file is missing', async () => {
    const app = await buildApp();
    const response = await app.inject(
      '/api/access-benchmarks?journeyLimit=30&walkMinutes=10&includeTransfers=true',
    );
    expect(response.statusCode).toBe(404);
    await app.close();
  });

  it('returns 404 when the benchmarks file is invalid', async () => {
    const app = await buildApp('{"variants": "nope"}');
    const response = await app.inject(
      '/api/access-benchmarks?journeyLimit=30&walkMinutes=10&includeTransfers=true',
    );
    expect(response.statusCode).toBe(404);
    await app.close();
  });

  it('returns 400 for an invalid query', async () => {
    const app = await buildApp(JSON.stringify(benchmarks));
    const responses = await Promise.all([
      app.inject('/api/access-benchmarks?journeyLimit=30&walkMinutes=10'),
      app.inject('/api/access-benchmarks?journeyLimit=abc&walkMinutes=10&includeTransfers=true'),
      app.inject('/api/access-benchmarks?journeyLimit=30&walkMinutes=10&includeTransfers=yes'),
    ]);
    for (const response of responses) {
      expect(response.statusCode).toBe(400);
      expect(response.json()).toEqual({ error: 'Invalid access benchmark request' });
    }
    await app.close();
  });
});
