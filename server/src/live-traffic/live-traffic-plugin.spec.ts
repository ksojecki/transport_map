import Fastify from 'fastify';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LiveTrafficResponseSchema } from '@ksojecki/transport-heat-map-shared';
import type { LiveTrafficQueries } from './queries.ts';
import { liveTrafficPlugin } from './live-traffic-plugin.ts';

const store = {
  stopIndex: (provider: string, stopId: string) => (stopId === 'gdansk:15085' ? 0 : -1),
  stop: () => ({
    provider: 'gdansk',
    id: 'gdansk:15085',
    name: 'Sopot Zeromskiego 02',
    latitude: 54.440509,
    longitude: 18.551271,
  }),
};

function createQueries(): LiveTrafficQueries {
  return {
    roads: vi.fn<LiveTrafficQueries['roads']>(async () => [
      {
        segmentId: '31947',
        coordinates: [
          [18.55, 54.44],
          [18.56, 54.45],
        ],
        intensity: 20,
        measuredAt: new Date('2026-12-31T01:12:51Z'),
      },
      {
        segmentId: '31948',
        coordinates: [[18.6, 54.5]],
        intensity: 5,
        measuredAt: new Date('2026-12-31T01:12:51Z'),
      },
    ]),
    usualBusy: vi.fn<LiveTrafficQueries['usualBusy']>(async () => [
      { segmentId: '31947', usualBusy: 45 },
    ]),
    roadSpeeds: vi.fn<LiveTrafficQueries['roadSpeeds']>(async () => [
      {
        segmentId: '40001',
        coordinates: [
          [18.55, 54.44],
          [18.56, 54.45],
        ],
        speed: 32,
        measuredAt: new Date('2026-12-31T01:12:51Z'),
      },
      {
        segmentId: '40002',
        coordinates: [[18.6, 54.5]],
        speed: 50,
        measuredAt: new Date('2026-12-31T01:12:51Z'),
      },
    ]),
    usualSpeeds: vi.fn<LiveTrafficQueries['usualSpeeds']>(async () => [
      { segmentId: '40001', usualSpeed: 60 },
    ]),
    delays: vi.fn<LiveTrafficQueries['delays']>(async () => [
      { provider: 'gdansk', stopId: '15085', delaySec: 90 },
      { provider: 'gdansk', stopId: '15085', delaySec: 30 },
      { provider: 'gdansk', stopId: '404', delaySec: 999 },
    ]),
  };
}

async function createApp(queries: LiveTrafficQueries) {
  const app = Fastify();
  await app.register(liveTrafficPlugin, { store, queries });
  return app;
}

describe('live traffic plugin', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-31T01:13:00Z') });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('answers with a response that matches the schema, joining usual busy levels and grouped delays', async () => {
    const queries = createQueries();
    const app = await createApp(queries);

    const response = await app.inject({ url: '/api/live-traffic' });

    expect(response.statusCode).toBe(200);
    const body = LiveTrafficResponseSchema.parse(response.json());
    expect(body.roads).toEqual([
      {
        segmentId: '31947',
        coordinates: [
          [18.55, 54.44],
          [18.56, 54.45],
        ],
        intensity: 20,
        usualBusy: 45,
        measuredAt: '2026-12-31T01:12:51.000Z',
      },
      {
        segmentId: '31948',
        coordinates: [[18.6, 54.5]],
        intensity: 5,
        usualBusy: null,
        measuredAt: '2026-12-31T01:12:51.000Z',
      },
    ]);
    expect(body.roadSpeeds).toEqual([
      {
        segmentId: '40001',
        coordinates: [
          [18.55, 54.44],
          [18.56, 54.45],
        ],
        speed: 32,
        usualSpeed: 60,
        measuredAt: '2026-12-31T01:12:51.000Z',
      },
    ]);
    expect(body.delays).toEqual([
      expect.objectContaining({
        stopName: 'Sopot Zeromskiego 02',
        medianDelaySec: 60,
        tripCount: 2,
      }),
    ]);
    await app.close();
  });

  it('caches the response for 60 seconds and usual busy levels for an hour', async () => {
    const queries = createQueries();
    const app = await createApp(queries);

    await app.inject({ url: '/api/live-traffic' });
    await app.inject({ url: '/api/live-traffic' });
    expect(queries.roads).toHaveBeenCalledTimes(1);

    vi.setSystemTime(new Date('2026-12-31T01:14:01Z'));
    await app.inject({ url: '/api/live-traffic' });
    expect(queries.roads).toHaveBeenCalledTimes(2);
    expect(queries.usualBusy).toHaveBeenCalledTimes(1);

    vi.setSystemTime(new Date('2026-12-31T02:14:01Z'));
    await app.inject({ url: '/api/live-traffic' });
    expect(queries.usualBusy).toHaveBeenCalledTimes(2);
    await app.close();
  });

  it('shares one in-flight computation between concurrent requests', async () => {
    const queries = createQueries();
    const app = await createApp(queries);

    await Promise.all([
      app.inject({ url: '/api/live-traffic' }),
      app.inject({ url: '/api/live-traffic' }),
    ]);
    expect(queries.roads).toHaveBeenCalledTimes(1);
    await app.close();
  });

  it('answers 503 with a generic message on database failure and recovers without waiting for a TTL', async () => {
    const queries = createQueries();
    vi.mocked(queries.roads).mockRejectedValueOnce(
      new Error('connect ECONNREFUSED postgres://user:secret@db.internal:5432/transport'),
    );
    const app = await createApp(queries);

    const failed = await app.inject({ url: '/api/live-traffic' });
    expect(failed.statusCode).toBe(503);
    expect(failed.json()).toEqual({ error: 'Live traffic is temporarily unavailable' });
    expect(failed.body).not.toContain('secret');

    const recovered = await app.inject({ url: '/api/live-traffic' });
    expect(recovered.statusCode).toBe(200);
    expect(queries.roads).toHaveBeenCalledTimes(2);
    await app.close();
  });

  it('answers 200 with null usual busy levels when that query fails, and retries it after the response TTL', async () => {
    const queries = createQueries();
    vi.mocked(queries.usualBusy).mockRejectedValueOnce(
      new Error('canceling statement due to statement timeout'),
    );
    const app = await createApp(queries);

    const degraded = await app.inject({ url: '/api/live-traffic' });
    expect(degraded.statusCode).toBe(200);
    expect(LiveTrafficResponseSchema.parse(degraded.json()).roads[0].usualBusy).toBeNull();

    vi.setSystemTime(new Date('2026-12-31T01:14:01Z'));
    const recovered = await app.inject({ url: '/api/live-traffic' });
    expect(queries.usualBusy).toHaveBeenCalledTimes(2);
    expect(LiveTrafficResponseSchema.parse(recovered.json()).roads[0].usualBusy).toBe(45);
    await app.close();
  });

  it('answers 200 with no road speeds when the usual speed query fails', async () => {
    const queries = createQueries();
    vi.mocked(queries.usualSpeeds).mockRejectedValueOnce(
      new Error('canceling statement due to statement timeout'),
    );
    const app = await createApp(queries);

    const degraded = await app.inject({ url: '/api/live-traffic' });
    expect(degraded.statusCode).toBe(200);
    expect(LiveTrafficResponseSchema.parse(degraded.json()).roadSpeeds).toEqual([]);
    await app.close();
  });
});
