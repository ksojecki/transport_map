import type { FastifyInstance, FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import { statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import {
  AddressSearchQuerySchema,
  AddressSearchResponseSchema,
  AvailabilityResponseSchema,
  CoverageRequestSchema,
  ErrorResponseSchema,
  HealthResponseSchema,
  TARGET_REGION_BOUNDS,
} from '@ksojecki/transport-heat-map-shared';
import { calculateCoverage, getTravelAvailability } from './routing.ts';
import { rankExplicitLocality } from './geocoding.ts';
import { resolveDataDirectory } from './data-directory.ts';
import {
  createAddressLookup,
  normalizeQuery,
  ProviderRateLimitedError,
  providerUserAgent,
} from './address-provider.ts';
import { readTimetableStore } from './timetable-store-read.ts';
import { createRequestGate, type GateTicket } from './request-gate.ts';
import type { TimetableStore } from './timetable-store-load.ts';
import { resolveAddressIndexPath } from './address-index/address-index-build.ts';
import { openAddressIndex, type AddressIndex } from './address-index/address-index-read.ts';

export type RoutingPluginOptions = {
  dataDirectory?: string;
  storePath?: string;
  /** Local address index (default `address-index.sqlite` in the data directory). */
  addressIndexPath?: string;
  fetch?: typeof globalThis.fetch;
  /** Minimum gap between outbound geocoder calls; defaults to one second. */
  addressProviderIntervalMs?: number;
  /** Overrides the User-Agent sent to the geocoders (env `ADDRESS_PROVIDER_USER_AGENT`). */
  addressProviderUserAgent?: string;
};

type AddressResult = { address: string; latitude: number; longitude: number };
type Fetcher = typeof globalThis.fetch;
type AddressLookup = ReturnType<typeof createAddressLookup<AddressResult[]>>;
type ProviderClient = {
  fetcher: Fetcher;
  lookup: AddressLookup;
  userAgent: string;
  index?: AddressIndex;
};
const bounded = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
const unavailable = ErrorResponseSchema.parse({ error: 'Address provider unavailable' });
const rateLimited = ErrorResponseSchema.parse({
  error: 'Address provider rate limit reached. Try again in a minute.',
  code: 'rate_limited',
});
const invalidQuery = ErrorResponseSchema.parse({ error: 'q must contain 3 to 200 characters' });

function openStore(options: RoutingPluginOptions, log: (message: string) => void) {
  const storePath =
    options.storePath ?? join(options.dataDirectory ?? resolveDataDirectory(), 'timetable.bin');
  const store = readTimetableStore(storePath);
  log(
    `Loaded timetable store ${storePath} (${statSync(storePath).size} bytes, ${store.stopCount} stops)`,
  );
  return store;
}

function registerAvailabilityRoute(app: FastifyInstance, store: TimetableStore) {
  app.get<{ Querystring: { includeRail?: string } }>(
    '/api/availability',
    async (request, reply) => {
      const includeRail = request.query.includeRail !== 'false';
      if (
        request.query.includeRail !== undefined &&
        !['true', 'false'].includes(request.query.includeRail)
      ) {
        return reply
          .code(400)
          .send(ErrorResponseSchema.parse({ error: 'Invalid availability request' }));
      }
      return AvailabilityResponseSchema.parse(getTravelAvailability(store, includeRail));
    },
  );
}

function photonResults(payload: {
  features?: Array<{
    properties?: Record<string, string>;
    geometry?: { coordinates?: number[] };
  }>;
}): AddressResult[] {
  return (payload.features ?? []).flatMap((feature) => {
    const [longitude, latitude] = feature.geometry?.coordinates ?? [];
    const properties = feature.properties ?? {};
    if (
      !bounded(latitude, TARGET_REGION_BOUNDS.south, TARGET_REGION_BOUNDS.north) ||
      !bounded(longitude, TARGET_REGION_BOUNDS.west, TARGET_REGION_BOUNDS.east)
    ) {
      return [];
    }
    const address = [
      [properties.street, properties.housenumber].filter(Boolean).join(' ') || properties.name,
      properties.city || properties.district,
    ]
      .filter(Boolean)
      .join(', ');
    return address ? [{ address, latitude, longitude }] : [];
  });
}

/** Answers from the local index; otherwise logs the fallback so its frequency stays visible. */
function localResults(
  provider: ProviderClient,
  request: FastifyRequest,
  query: string,
  fallbackProvider: 'photon' | 'nominatim',
): AddressResult[] | undefined {
  const results = provider.index?.search(query, 5);
  if (results?.length) {
    return results;
  }
  request.log.warn(
    { query, provider: fallbackProvider },
    'Address lookup fell back to a third-party provider',
  );
  return undefined;
}

function replyProviderFailure(reply: FastifyReply, error: unknown) {
  if (error instanceof ProviderRateLimitedError) {
    return reply.code(429).header('Retry-After', '60').send(rateLimited);
  }
  return reply.code(502).send(unavailable);
}

function assertProviderOk(response: Response) {
  if (response.status === 429 || response.status === 403) {
    throw new ProviderRateLimitedError();
  }
  if (!response.ok) {
    throw new Error(`Address provider responded with HTTP ${response.status}`);
  }
}

function registerSuggestRoute(app: FastifyInstance, provider: ProviderClient) {
  app.get<{ Querystring: { q?: string } }>('/api/addresses/suggest', async (request, reply) => {
    const query = AddressSearchQuerySchema.safeParse(request.query);
    if (!query.success) {
      return reply.code(400).send(invalidQuery);
    }
    const q = normalizeQuery(query.data.q);
    const local = localResults(provider, request, q, 'photon');
    if (local) {
      return AddressSearchResponseSchema.parse({ results: local });
    }
    const params = new URLSearchParams({
      q,
      limit: '5',
      lat: '54.352',
      lon: '18.646',
      lang: 'pl',
      bbox: `${TARGET_REGION_BOUNDS.west},${TARGET_REGION_BOUNDS.south},${TARGET_REGION_BOUNDS.east},${TARGET_REGION_BOUNDS.north}`,
    });
    try {
      const results = await provider.lookup(`suggest:${q}`, async () => {
        const response = await provider.fetcher(`https://photon.komoot.io/api/?${params}`, {
          headers: { 'User-Agent': provider.userAgent },
          signal: AbortSignal.timeout(8000),
        });
        assertProviderOk(response);
        return photonResults((await response.json()) as Parameters<typeof photonResults>[0]);
      });
      return AddressSearchResponseSchema.parse({ results });
    } catch (error) {
      return replyProviderFailure(reply, error);
    }
  });
}

function registerSearchRoute(app: FastifyInstance, provider: ProviderClient) {
  app.get<{ Querystring: { q?: string } }>('/api/addresses/search', async (request, reply) => {
    const query = AddressSearchQuerySchema.safeParse(request.query);
    if (!query.success) {
      return reply.code(400).send(invalidQuery);
    }
    const q = normalizeQuery(query.data.q);
    const local = localResults(provider, request, q, 'nominatim');
    if (local) {
      return AddressSearchResponseSchema.parse({ results: local });
    }
    const params = new URLSearchParams({
      q,
      format: 'jsonv2',
      limit: '5',
      addressdetails: '1',
      countrycodes: 'pl',
      viewbox: `${TARGET_REGION_BOUNDS.west},${TARGET_REGION_BOUNDS.north},${TARGET_REGION_BOUNDS.east},${TARGET_REGION_BOUNDS.south}`,
      bounded: '1',
    });
    try {
      const results = await provider.lookup(`search:${q}`, async () => {
        const response = await provider.fetcher(
          `https://nominatim.openstreetmap.org/search?${params}`,
          { headers: { 'User-Agent': provider.userAgent }, signal: AbortSignal.timeout(8000) },
        );
        assertProviderOk(response);
        const payload = (await response.json()) as Array<{
          display_name?: string;
          lat?: string;
          lon?: string;
          address?: Record<string, unknown>;
        }>;
        const found = payload.flatMap((item) => {
          const latitude = Number(item.lat);
          const longitude = Number(item.lon);
          return item.display_name &&
            bounded(latitude, TARGET_REGION_BOUNDS.south, TARGET_REGION_BOUNDS.north) &&
            bounded(longitude, TARGET_REGION_BOUNDS.west, TARGET_REGION_BOUNDS.east)
            ? [{ address: item.display_name, latitude, longitude, locality: item.address }]
            : [];
        });
        return rankExplicitLocality(q, found).map(({ address, latitude, longitude }) => ({
          address,
          latitude,
          longitude,
        }));
      });
      return AddressSearchResponseSchema.parse({ results });
    } catch (error) {
      return replyProviderFailure(reply, error);
    }
  });
}

function registerCoverageRoute(app: FastifyInstance, store: TimetableStore) {
  // One coverage request per process: the work is synchronous, so concurrency only multiplies
  // the response, JSON and compression buffers held in memory (256 MB limit).
  const coverageGate = createRequestGate();
  const tickets = new WeakMap<object, GateTicket>();
  const releaseTicket = async (request: object) => tickets.get(request)?.release();

  app.post<{ Body: unknown }>(
    '/api/coverage',
    {
      onResponse: releaseTicket,
      onRequestAbort: releaseTicket,
      onError: releaseTicket,
      onTimeout: releaseTicket,
    },
    async (request, reply) => {
      const input = CoverageRequestSchema.safeParse(request.body);
      if (!input.success) {
        return reply
          .code(400)
          .send(ErrorResponseSchema.parse({ error: 'Invalid coverage request' }));
      }
      const ticket = coverageGate.acquire();
      tickets.set(request, ticket);
      // A blocked event loop can hide the abort from Fastify's hooks; the raw socket close still fires.
      reply.raw.once('close', ticket.release);
      if (!(await ticket.ready) || reply.raw.destroyed) {
        // Client left while queued; nothing to compute.
        ticket.release();
        return reply.code(499).send();
      }
      return calculateCoverage(store, input.data);
    },
  );
}

export const routingPlugin: FastifyPluginAsync<RoutingPluginOptions> = async (app, options) => {
  const store = openStore(options, (message) => app.log.info(message));
  const provider: ProviderClient = {
    fetcher: options.fetch ?? globalThis.fetch,
    lookup: createAddressLookup<AddressResult[]>({ intervalMs: options.addressProviderIntervalMs }),
    userAgent: options.addressProviderUserAgent ?? providerUserAgent(),
    index: openAddressIndex(
      options.addressIndexPath ??
        resolveAddressIndexPath(
          options.storePath ? dirname(options.storePath) : options.dataDirectory,
        ),
    ),
  };
  if (provider.index) {
    app.addHook('onClose', async () => provider.index?.close());
  } else {
    app.log.warn(
      'Address index not found; every address lookup falls back to Photon and Nominatim',
    );
  }

  app.get('/api/health', async () =>
    HealthResponseSchema.parse({ status: 'ok', database: 'ready' }),
  );
  registerAvailabilityRoute(app, store);
  registerSuggestRoute(app, provider);
  registerSearchRoute(app, provider);
  registerCoverageRoute(app, store);
};
