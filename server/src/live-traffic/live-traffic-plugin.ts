import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { Pool } from 'pg';
import {
  ErrorResponseSchema,
  LiveTrafficResponseSchema,
  type LiveTrafficResponse,
} from '@ksojecki/transport-heat-map-shared';
import type { TimetableStore } from '../routing/timetable-store/load.ts';
import { groupDelaysIntoCells, type StopResolver } from './delay-cells.ts';
import { createLiveTrafficQueries, type LiveTrafficQueries } from './queries.ts';
import { createTtlCache } from './ttl-cache.ts';

const RESPONSE_TTL_MS = 60 * 1000;
const USUAL_TTL_MS = 60 * 60 * 1000;
const UNAVAILABLE = ErrorResponseSchema.parse({ error: 'Live traffic is temporarily unavailable' });

export type LiveTrafficPluginOptions = {
  store: Pick<TimetableStore, 'stopIndex' | 'stop'>;
  /** Defaults to a read-only pool on `DATABASE_URL`. */
  queries?: LiveTrafficQueries;
};

/** Feature flag for live traffic; the route and the database pool exist only when it is on. */
export function isLiveTrafficEnabled(): boolean {
  return process.env.LIVE_TRAFFIC_ENABLED === 'true';
}

function openQueries(app: FastifyInstance): LiveTrafficQueries {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('LIVE_TRAFFIC_ENABLED=true requires DATABASE_URL');
  }
  const pool = new Pool({
    connectionString,
    max: 2,
    connectionTimeoutMillis: 5000,
    statement_timeout: 15000,
    options: '-c default_transaction_read_only=on',
  });
  pool.on('error', (error) => app.log.error({ err: error }, 'Live traffic database client error'));
  app.addHook('onClose', () => pool.end());
  return createLiveTrafficQueries(pool);
}

function stopResolver(store: LiveTrafficPluginOptions['store']): StopResolver {
  // Store stop ids carry the provider prefix; GTFS-RT stop ids do not.
  return (provider, stopId) => {
    const index = store.stopIndex(provider, `${provider}:${stopId}`);
    return index < 0 ? undefined : store.stop(index);
  };
}

export const liveTrafficPlugin: FastifyPluginAsync<LiveTrafficPluginOptions> = async (
  app,
  options,
) => {
  const queries = options.queries ?? openQueries(app);
  const resolveStop = stopResolver(options.store);
  const usualBusyCache = createTtlCache<Map<string, number>>(USUAL_TTL_MS);
  const usualSpeedCache = createTtlCache<Map<string, number>>(USUAL_TTL_MS);
  const responseCache = createTtlCache<LiveTrafficResponse>(RESPONSE_TTL_MS);

  // Not cached on failure: the cache drops the failed load, so the next computation retries.
  const loadUsual = (
    cache: typeof usualBusyCache,
    label: string,
    load: () => Promise<Map<string, number>>,
  ) =>
    cache.get(load).catch((error: unknown) => {
      app.log.error({ err: error }, `Live traffic ${label} query failed`);
      return new Map<string, number>();
    });

  const computeResponse = async (): Promise<LiveTrafficResponse> => {
    const [roads, usualBusy, roadSpeeds, usualSpeeds, observations] = await Promise.all([
      queries.roads(),
      loadUsual(usualBusyCache, 'usual busy', async () => {
        const rows = await queries.usualBusy();
        return new Map(rows.map((row) => [row.segmentId, row.usualBusy]));
      }),
      queries.roadSpeeds(),
      loadUsual(usualSpeedCache, 'usual speed', async () => {
        const rows = await queries.usualSpeeds();
        return new Map(rows.map((row) => [row.segmentId, row.usualSpeed]));
      }),
      queries.delays(),
    ]);
    return LiveTrafficResponseSchema.parse({
      generatedAt: new Date().toISOString(),
      roads: roads.map((road) => ({
        segmentId: road.segmentId,
        coordinates: road.coordinates,
        intensity: road.intensity,
        usualBusy: usualBusy.get(road.segmentId) ?? null,
        measuredAt: road.measuredAt.toISOString(),
      })),
      // A zero usual speed is dropped too: the schema requires a positive one.
      roadSpeeds: roadSpeeds.flatMap((road) => {
        const usualSpeed = usualSpeeds.get(road.segmentId);
        return usualSpeed
          ? [
              {
                segmentId: road.segmentId,
                coordinates: road.coordinates,
                speed: road.speed,
                usualSpeed,
                measuredAt: road.measuredAt.toISOString(),
              },
            ]
          : [];
      }),
      delays: groupDelaysIntoCells(observations, resolveStop),
    });
  };

  app.get('/api/live-traffic', async (request, reply) => {
    try {
      return await responseCache.get(computeResponse);
    } catch (error) {
      request.log.error({ err: error }, 'Live traffic query failed');
      return reply.code(503).send(UNAVAILABLE);
    }
  });
};
