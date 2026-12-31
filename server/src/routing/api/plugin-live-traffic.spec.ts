import { unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Fastify from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fixture } from '../coverage/fixtures.test-utils.ts';
import { buildTimetableStore } from '../timetable-store/store.ts';
import { routingPlugin } from './plugin.ts';

const storePath = join(dirname(fileURLToPath(import.meta.url)), `live-traffic-${process.pid}.bin`);
let savedDatabaseUrl: string | undefined;

beforeEach(() => {
  savedDatabaseUrl = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  const { db, addProvider, addStop, addTrip } = fixture();
  addProvider('p');
  addStop('p', 'p:start', 54.35, 18.65);
  addStop('p', 'p:end', 54.351, 18.651);
  addTrip('p', 'p:trip', 'p:weekday', [
    ['p:start', '08:02:00', '08:02:00'],
    ['p:end', '08:10:00', '08:10:00'],
  ]);
  writeFileSync(storePath, buildTimetableStore(db));
  db.close();
});

afterEach(() => {
  unlinkSync(storePath);
  if (savedDatabaseUrl === undefined) {
    delete process.env.DATABASE_URL;
  } else {
    process.env.DATABASE_URL = savedDatabaseUrl;
  }
});

describe('live traffic route flag', () => {
  it('does not register the route when the flag is off', async () => {
    const app = Fastify({ logger: false });
    await app.register(routingPlugin, { storePath, liveTrafficEnabled: false });

    const response = await app.inject({ url: '/api/live-traffic' });

    expect(response.statusCode).toBe(404);
    await app.close();
  });

  it('fails startup when the flag is on without DATABASE_URL', async () => {
    const app = Fastify({ logger: false });
    const start = async () => {
      await app.register(routingPlugin, { storePath, liveTrafficEnabled: true });
      await app.ready();
    };

    await expect(start()).rejects.toThrow('LIVE_TRAFFIC_ENABLED=true requires DATABASE_URL');
  });
});
