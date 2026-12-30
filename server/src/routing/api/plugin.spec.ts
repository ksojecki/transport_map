import { createHash } from 'node:crypto';
import { unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import Fastify from 'fastify';
import fastifyCompress from '@fastify/compress';
import { afterEach, describe, expect, it } from 'vitest';
import { CoverageResponseSchema } from '@ksojecki/transport-heat-map-shared';
import { baseRequest, fixture } from '../coverage/fixtures.test-utils.ts';
import { routingPlugin } from './plugin.ts';
import { buildTimetableStore } from '../timetable-store/store.ts';

const storePath = join(dirname(fileURLToPath(import.meta.url)), `plugin-${process.pid}.bin`);
const delaysPath = join(dirname(fileURLToPath(import.meta.url)), `delays-${process.pid}.bin`);
const removeFile = (path: string) => {
  try {
    unlinkSync(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw error;
    }
  }
};
const removeStore = () => {
  removeFile(storePath);
  removeFile(delaysPath);
};
// Builds the store file from the fixture db and closes it.
const writeStore = (db: ReturnType<typeof fixture>['db']) => {
  writeFileSync(storePath, buildTimetableStore(db));
  db.close();
};
const writeSingleBucketDelays = () => {
  const strings = ['p', 'route', 'end'];
  const countBuf = Buffer.alloc(4);
  countBuf.writeUInt32LE(strings.length, 0);
  const encoded = strings.map((s) => Buffer.from(s, 'utf8'));
  const stringTable = Buffer.concat([
    countBuf,
    ...encoded.flatMap((buf) => {
      const len = Buffer.alloc(2);
      len.writeUInt16LE(buf.length, 0);
      return [len, buf];
    }),
  ]);
  const bucket = Buffer.alloc(28);
  bucket.writeUInt32LE(0, 0);
  bucket.writeUInt32LE(1, 4);
  bucket.writeUInt32LE(2, 8);
  bucket.writeUInt16LE(0, 12);
  bucket.writeUInt16LE(16, 14);
  bucket.writeInt32LE(180, 16);
  bucket.writeInt32LE(360, 20);
  bucket.writeUInt16LE(0, 24);
  bucket.writeUInt16LE(20, 26);
  const payload = Buffer.concat([stringTable, bucket]);
  const header = Buffer.alloc(48);
  Buffer.from('HMOD', 'ascii').copy(header, 0);
  header.writeUInt32LE(1, 4);
  header.writeUInt32LE(stringTable.length, 8);
  header.writeUInt32LE(1, 12);
  createHash('sha256').update(payload).digest().copy(header, 16);
  writeFileSync(delaysPath, Buffer.concat([header, payload]));
};

afterEach(removeStore);

describe('routingPlugin', () => {
  it('serves health, validates requests, computes coverage', async () => {
    const { db, addProvider, addStop, addTrip } = fixture();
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
    writeStore(db);

    const app = Fastify({ logger: false });
    await app.register(routingPlugin, { storePath });

    try {
      const health = await app.inject('/api/health');
      expect(health.statusCode).toBe(200);
      expect(health.json()).toEqual({ status: 'ok', database: 'ready' });

      const availability = await app.inject('/api/availability');
      expect(availability.statusCode).toBe(200);
      expect(availability.json()).toEqual({
        start: '2026-10-01',
        end: '2026-12-01',
        observedTimingAvailable: false,
      });
      const cityAvailability = await app.inject('/api/availability?includeRail=false');
      expect(cityAvailability.json()).toEqual({
        start: '2026-10-01',
        end: '2026-10-30',
        observedTimingAvailable: false,
      });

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

      const invalidQuery = await app.inject('/api/addresses/suggest?q=x');
      expect(invalidQuery.statusCode).toBe(400);
      expect(invalidQuery.json()).toEqual({ error: 'q must contain 3 to 200 characters' });
    } finally {
      await app.close();
    }
  });
  it('compresses large JSON responses when the client accepts gzip', async () => {
    const { db, addProvider, addStop, addTrip } = fixture();
    addProvider('p');
    addStop('p', 'p:start', 54.35, 18.65);
    addStop('p', 'p:end', 54.351, 18.651);
    addTrip('p', 'p:trip', 'p:weekday', [
      ['p:start', '08:02:00', '08:02:00'],
      ['p:end', '08:10:00', '08:10:00'],
    ]);
    writeStore(db);

    const app = Fastify({ logger: false });
    await app.register(fastifyCompress);
    await app.register(routingPlugin, { storePath });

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
  it('fails registration with a build hint when the store file is missing', async () => {
    const app = Fastify({ logger: false });
    await expect(app.register(routingPlugin, { storePath })).rejects.toThrow(/setup:ensure/);
    await app.close();
  });
  it('serves concurrent coverage requests through the gate with sequential-identical bodies', async () => {
    const { db, addProvider, addStop, addTrip } = fixture();
    addProvider('p');
    addStop('p', 'p:start', 54.35, 18.65);
    addStop('p', 'p:end', 54.351, 18.651);
    addTrip('p', 'p:trip', 'p:weekday', [
      ['p:start', '08:02:00', '08:02:00'],
      ['p:end', '08:10:00', '08:10:00'],
    ]);
    writeStore(db);
    const app = Fastify({ logger: false });
    await app.register(routingPlugin, { storePath });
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
    writeFileSync(storePath, 'not a timetable store');
    const app = Fastify({ logger: false });
    await expect(app.register(routingPlugin, { storePath })).rejects.toThrow('Timetable store');
    await app.close();
  });
  it('hides observed timing behind the feature flag until enabled', async () => {
    const { db, addProvider, addStop, addTrip } = fixture();
    addProvider('p');
    addStop('p', 'p:start', 54.35, 18.65);
    addStop('p', 'p:end', 54.351, 18.651);
    addTrip('p', 'p:trip', 'p:weekday', [
      ['p:start', '08:02:00', '08:02:00'],
      ['p:end', '08:10:00', '08:10:00'],
    ]);
    writeStore(db);
    writeSingleBucketDelays();

    const disabledApp = Fastify({ logger: false });
    await disabledApp.register(routingPlugin, { storePath, observedDelaysPath: delaysPath });
    try {
      const avail = await disabledApp.inject('/api/availability');
      expect(avail.json().observedTimingAvailable).toBe(false);
      const cov = await disabledApp.inject({
        method: 'POST',
        url: '/api/coverage',
        payload: { ...baseRequest, timingMode: 'typical' },
      });
      expect(cov.json().timing.mode).toBe('scheduled');
    } finally {
      await disabledApp.close();
    }

    const enabledApp = Fastify({ logger: false });
    await enabledApp.register(routingPlugin, {
      storePath,
      observedDelaysPath: delaysPath,
      observedTimingEnabled: true,
    });
    try {
      const avail = await enabledApp.inject('/api/availability');
      expect(avail.json().observedTimingAvailable).toBe(true);
      const cov = await enabledApp.inject({
        method: 'POST',
        url: '/api/coverage',
        payload: { ...baseRequest, timingMode: 'typical' },
      });
      expect(cov.json().timing.mode).toBe('typical');
    } finally {
      await enabledApp.close();
    }
  });
});
