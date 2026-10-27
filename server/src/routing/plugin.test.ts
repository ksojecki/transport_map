import { unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import Fastify from 'fastify';
import fastifyCompress from '@fastify/compress';
import { afterEach, describe, expect, it } from 'vitest';
import { CoverageResponseSchema } from '@ksojecki/transport-heat-map-shared';
import { baseRequest, fixture } from './test-fixtures.test-utils.ts';
import { routingPlugin } from './plugin.ts';
import { writeTimetableStore } from './timetable-store-file.ts';

const databasePath = join(dirname(fileURLToPath(import.meta.url)), `plugin-${process.pid}.sqlite`);

const fetcher: typeof fetch = async (input) => {
  const url = String(input);
  if (url.startsWith('https://photon.komoot.io/')) {
    return new Response(
      JSON.stringify({
        features: [
          {
            properties: { street: 'Długa', housenumber: '1', city: 'Gdańsk' },
            geometry: { coordinates: [18.65, 54.35] },
          },
          {
            properties: { name: 'Outside' },
            geometry: { coordinates: [20, 55] },
          },
        ],
      }),
    );
  }
  return new Response(
    JSON.stringify([
      {
        display_name: 'Jana z Kolna 1, Pruszcz Gdański',
        lat: '54.25',
        lon: '18.65',
        address: { city: 'Pruszcz Gdański' },
      },
      {
        display_name: 'Jana z Kolna 1, Gdańsk',
        lat: '54.35',
        lon: '18.65',
        address: { city: 'Gdańsk' },
      },
    ]),
  );
};
const storePath = join(dirname(fileURLToPath(import.meta.url)), `plugin-${process.pid}.bin`);
const removeDatabase = () => {
  for (const path of [databasePath, storePath]) {
    try {
      unlinkSync(path);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        throw error;
      }
    }
  }
};

afterEach(removeDatabase);

describe('routingPlugin', () => {
  it('serves health, validates requests, computes coverage, and uses mocked geocoders', async () => {
    const { db, addProvider, addStop, addTrip } = fixture(databasePath);
    addProvider('p');
    addStop('p', 'p:start', 54.35, 18.65);
    addStop('p', 'p:end', 54.351, 18.651);
    addTrip('p', 'p:trip', 'p:weekday', [
      ['p:start', '08:02:00', '08:02:00'],
      ['p:end', '08:10:00', '08:10:00'],
    ]);
    addProvider('rail');
    addStop('rail', 'rail:start', 54.35, 18.65);
    addStop('rail', 'rail:end', 54.351, 18.651);
    addTrip('rail', 'rail:trip', 'rail:weekday', [
      ['rail:start', '06:00:00', '06:00:00'],
      ['rail:end', '23:00:00', '23:00:00'],
    ]);
    db.prepare('UPDATE routes SET route_type=2 WHERE provider=?').run('rail');
    db.prepare('INSERT INTO calendar_dates VALUES (?,?,?,?)').run(
      'rail',
      'rail:weekday',
      '20261201',
      '1',
    );
    db.close();

    const app = Fastify({ logger: false });
    await app.register(routingPlugin, { databasePath, fetch: fetcher });

    try {
      const health = await app.inject('/api/health');
      expect(health.statusCode).toBe(200);
      expect(health.json()).toEqual({ status: 'ok', database: 'ready' });

      const availability = await app.inject('/api/availability');
      expect(availability.statusCode).toBe(200);
      expect(availability.json()).toEqual({ start: '2026-10-01', end: '2026-12-01' });
      const cityAvailability = await app.inject('/api/availability?includeRail=false');
      expect(cityAvailability.json()).toEqual({ start: '2026-10-01', end: '2026-10-30' });

      const invalid = await app.inject({
        method: 'POST',
        url: '/api/coverage',
        payload: { ...baseRequest, latitude: 91 },
      });
      expect(invalid.statusCode).toBe(400);
      expect(invalid.json()).toEqual({ error: 'Invalid coverage request' });

      const coverage = await app.inject({
        method: 'POST',
        url: '/api/coverage',
        payload: baseRequest,
      });
      expect(coverage.statusCode).toBe(200);
      expect(() => CoverageResponseSchema.parse(coverage.json())).not.toThrow();
      expect(coverage.json().destinations[0].stop.id).toBe('p:end');
      const cityCoverage = await app.inject({
        method: 'POST',
        url: '/api/coverage',
        payload: { ...baseRequest, includeRail: false },
      });
      expect(
        cityCoverage
          .json()
          .destinations.some(
            ({ stop }: { stop: { provider: string } }) => stop.provider === 'rail',
          ),
      ).toBe(false);

      const suggestions = await app.inject('/api/addresses/suggest?q=Długa');
      expect(suggestions.statusCode).toBe(200);
      expect(suggestions.json()).toEqual({
        results: [{ address: 'Długa 1, Gdańsk', latitude: 54.35, longitude: 18.65 }],
      });

      const search = await app.inject('/api/addresses/search?q=Jana%20Gdansk');
      expect(search.statusCode).toBe(200);
      expect(search.json().results[0].address).toBe('Jana z Kolna 1, Gdańsk');

      const invalidQuery = await app.inject('/api/addresses/suggest?q=x');
      expect(invalidQuery.statusCode).toBe(400);
      expect(invalidQuery.json()).toEqual({ error: 'q must contain 3 to 200 characters' });
    } finally {
      await app.close();
    }
  });
  it('compresses large JSON responses when the client accepts gzip', async () => {
    const { db, addProvider, addStop, addTrip } = fixture(databasePath);
    addProvider('p');
    addStop('p', 'p:start', 54.35, 18.65);
    addStop('p', 'p:end', 54.351, 18.651);
    addTrip('p', 'p:trip', 'p:weekday', [
      ['p:start', '08:02:00', '08:02:00'],
      ['p:end', '08:10:00', '08:10:00'],
    ]);
    db.close();

    const app = Fastify({ logger: false });
    await app.register(fastifyCompress);
    await app.register(routingPlugin, { databasePath, fetch: fetcher });

    try {
      const response = await app.inject({
        method: 'POST',
        url: '/api/coverage',
        headers: { 'accept-encoding': 'gzip' },
        payload: baseRequest,
      });
      expect(response.statusCode).toBe(200);
      expect(response.headers['content-encoding']).toBe('gzip');
      expect(
        CoverageResponseSchema.parse(JSON.parse(gunzipSync(response.rawPayload).toString())),
      ).toBeDefined();
    } finally {
      await app.close();
    }
  });
  it('serves coverage from a prebuilt store identically to the SQLite fallback', async () => {
    const { db, addProvider, addStop, addTrip } = fixture(databasePath);
    addProvider('p');
    addStop('p', 'p:start', 54.35, 18.65);
    addStop('p', 'p:end', 54.351, 18.651);
    addTrip('p', 'p:trip', 'p:weekday', [
      ['p:start', '08:02:00', '08:02:00'],
      ['p:end', '08:10:00', '08:10:00'],
    ]);
    db.close();
    const coverage = async (storeFile: string) => {
      const app = Fastify({ logger: false });
      await app.register(routingPlugin, { databasePath, storePath: storeFile, fetch: fetcher });
      try {
        return (await app.inject({ method: 'POST', url: '/api/coverage', payload: baseRequest }))
          .body;
      } finally {
        await app.close();
      }
    };
    const fallback = await coverage(storePath);
    writeTimetableStore(databasePath, storePath);
    expect(await coverage(storePath)).toBe(fallback);
  });
  it('serves concurrent coverage requests through the gate with sequential-identical bodies', async () => {
    const { db, addProvider, addStop, addTrip } = fixture(databasePath);
    addProvider('p');
    addStop('p', 'p:start', 54.35, 18.65);
    addStop('p', 'p:end', 54.351, 18.651);
    addTrip('p', 'p:trip', 'p:weekday', [
      ['p:start', '08:02:00', '08:02:00'],
      ['p:end', '08:10:00', '08:10:00'],
    ]);
    db.close();
    const app = Fastify({ logger: false });
    await app.register(routingPlugin, { databasePath, fetch: fetcher });
    const post = () => app.inject({ method: 'POST', url: '/api/coverage', payload: baseRequest });
    try {
      const sequential = (await post()).body;
      const concurrent = await Promise.all([post(), post(), post()]);
      expect(concurrent.map(({ statusCode }) => statusCode)).toEqual([200, 200, 200]);
      expect(concurrent.map(({ body }) => body)).toEqual([sequential, sequential, sequential]);
    } finally {
      await app.close();
    }
  });
  it('fails registration when the store file is corrupt', async () => {
    const { db } = fixture(databasePath);
    db.close();
    writeFileSync(storePath, 'not a timetable store');
    const app = Fastify({ logger: false });
    await expect(app.register(routingPlugin, { databasePath, storePath })).rejects.toThrow(
      'Timetable store',
    );
    await app.close();
  });
});
