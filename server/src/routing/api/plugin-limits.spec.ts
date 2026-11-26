import { unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Fastify from 'fastify';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CoverageResponse } from '@ksojecki/transport-heat-map-shared';
import { baseRequest, fixture } from '../coverage/fixtures.test-utils.ts';
import { buildTimetableStore } from '../timetable-store/store.ts';
import { routingPlugin } from './plugin.ts';
import * as routing from '../coverage/coverage.ts';
import type * as gate from './request-gate.ts';

vi.mock('../coverage/coverage.ts', async (importOriginal) => {
  const original = await importOriginal<typeof routing>();
  return {
    ...original,
    calculateCoverage: vi.fn<typeof routing.calculateCoverage>(original.calculateCoverage),
  };
});

const acquired = vi.fn<() => void>();
vi.mock('./request-gate.ts', async (importOriginal) => {
  const original = await importOriginal<typeof gate>();
  return {
    createRequestGate: (...args: Parameters<typeof original.createRequestGate>) => {
      const created = original.createRequestGate(...args);
      return {
        acquire() {
          acquired();
          return created.acquire();
        },
      };
    },
  };
});

const storePath = join(dirname(fileURLToPath(import.meta.url)), `limits-${process.pid}.bin`);

beforeEach(() => {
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
  acquired.mockClear();
});

const createApp = async (coverageRateLimit = { max: 100, timeWindow: 60_000 }) => {
  const app = Fastify({ logger: false });
  await app.register(routingPlugin, { storePath, coverageRateLimit });
  return app;
};

describe('coverage route limits', () => {
  it('answers 503 with Retry-After once the gate queue is full', async () => {
    const original = vi.mocked(routing.calculateCoverage).getMockImplementation()!;
    let finish!: () => void;
    const held = new Promise<void>((resolve) => (finish = resolve));
    let started!: () => void;
    const running = new Promise<void>((resolve) => (started = resolve));
    // The handler awaits its return value, so a pending promise keeps the slot held.
    vi.mocked(routing.calculateCoverage).mockImplementationOnce(
      (...args) =>
        (async () => {
          started();
          await held;
          return original(...args);
        })() as unknown as CoverageResponse,
    );
    const app = await createApp();
    const post = () => app.inject({ method: 'POST', url: '/api/coverage', payload: baseRequest });
    try {
      const first = post();
      await running;
      const queued = Array.from({ length: 4 }, post);
      try {
        await vi.waitFor(() => expect(acquired).toHaveBeenCalledTimes(5));
        const rejected = await post();
        expect(rejected.statusCode).toBe(503);
        expect(rejected.headers['retry-after']).toBe('5');
        expect(rejected.json()).toEqual({ error: 'Coverage service is busy. Try again later.' });
      } finally {
        finish();
      }
      const served = await Promise.all([first, ...queued]);
      expect(served.map(({ statusCode }) => statusCode)).toEqual([200, 200, 200, 200, 200]);
    } finally {
      await app.close();
    }
  });

  it('answers 429 to a client over the rate limit without affecting another client', async () => {
    const app = await createApp({ max: 2, timeWindow: 60_000 });
    const post = (client: string) =>
      app.inject({
        method: 'POST',
        url: '/api/coverage',
        payload: baseRequest,
        headers: { 'x-forwarded-for': `203.0.113.250, ${client}` },
      });
    try {
      expect((await post('198.51.100.1')).statusCode).toBe(200);
      expect((await post('198.51.100.1')).statusCode).toBe(200);
      const limited = await post('198.51.100.1');
      expect(limited.statusCode).toBe(429);
      expect(limited.headers['retry-after']).toBeDefined();
      expect(limited.json()).toMatchObject({
        error: 'Too many coverage requests. Try again later.',
      });
      expect((await post('198.51.100.2')).statusCode).toBe(200);
    } finally {
      await app.close();
    }
  });
});
