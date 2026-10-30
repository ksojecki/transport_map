import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { statSync } from 'node:fs';
import { join } from 'node:path';
import {
  AddressSearchQuerySchema,
  AddressSearchResponseSchema,
  AvailabilityResponseSchema,
  CoverageRequestSchema,
  ErrorResponseSchema,
  HealthResponseSchema,
} from '@ksojecki/transport-heat-map-shared';
import { calculateCoverage, getTravelAvailability } from './routing.ts';
import { rankExplicitLocality } from './geocoding.ts';
import { resolveDataDirectory } from './data-directory.ts';
import { TRICITY_BOUNDS } from './tricity.ts';
import { readTimetableStore } from './timetable-store-read.ts';
import { createRequestGate, type GateTicket } from './request-gate.ts';
import type { TimetableStore } from './timetable-store-load.ts';

export type RoutingPluginOptions = {
  dataDirectory?: string;
  storePath?: string;
  fetch?: typeof globalThis.fetch;
};

type AddressResult = { address: string; latitude: number; longitude: number };
type Fetcher = typeof globalThis.fetch;
const bounded = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
const unavailable = ErrorResponseSchema.parse({ error: 'Address provider unavailable' });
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
      !bounded(latitude, TRICITY_BOUNDS.south, TRICITY_BOUNDS.north) ||
      !bounded(longitude, TRICITY_BOUNDS.west, TRICITY_BOUNDS.east)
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

function registerSuggestRoute(app: FastifyInstance, fetcher: Fetcher) {
  app.get<{ Querystring: { q?: string } }>('/api/addresses/suggest', async (request, reply) => {
    const query = AddressSearchQuerySchema.safeParse(request.query);
    if (!query.success) {
      return reply.code(400).send(invalidQuery);
    }
    const params = new URLSearchParams({
      q: query.data.q,
      limit: '5',
      lat: '54.352',
      lon: '18.646',
      lang: 'pl',
      bbox: `${TRICITY_BOUNDS.west},${TRICITY_BOUNDS.south},${TRICITY_BOUNDS.east},${TRICITY_BOUNDS.north}`,
    });
    try {
      const response = await fetcher(`https://photon.komoot.io/api/?${params}`, {
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) {
        return reply.code(502).send(unavailable);
      }
      const payload = (await response.json()) as Parameters<typeof photonResults>[0];
      return AddressSearchResponseSchema.parse({ results: photonResults(payload) });
    } catch {
      return reply.code(502).send(unavailable);
    }
  });
}

function registerSearchRoute(app: FastifyInstance, fetcher: Fetcher) {
  app.get<{ Querystring: { q?: string } }>('/api/addresses/search', async (request, reply) => {
    const query = AddressSearchQuerySchema.safeParse(request.query);
    if (!query.success) {
      return reply.code(400).send(invalidQuery);
    }
    const params = new URLSearchParams({
      q: query.data.q,
      format: 'jsonv2',
      limit: '5',
      addressdetails: '1',
      countrycodes: 'pl',
      viewbox: `${TRICITY_BOUNDS.west},${TRICITY_BOUNDS.north},${TRICITY_BOUNDS.east},${TRICITY_BOUNDS.south}`,
      bounded: '1',
    });
    try {
      const response = await fetcher(`https://nominatim.openstreetmap.org/search?${params}`, {
        headers: { 'User-Agent': 'mapa-transportu/1.0 (local Tricity transit planner)' },
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) {
        return reply.code(502).send(unavailable);
      }
      const payload = (await response.json()) as Array<{
        display_name?: string;
        lat?: string;
        lon?: string;
        address?: Record<string, unknown>;
      }>;
      const results = payload.flatMap((item) => {
        const latitude = Number(item.lat);
        const longitude = Number(item.lon);
        return item.display_name &&
          bounded(latitude, TRICITY_BOUNDS.south, TRICITY_BOUNDS.north) &&
          bounded(longitude, TRICITY_BOUNDS.west, TRICITY_BOUNDS.east)
          ? [{ address: item.display_name, latitude, longitude, locality: item.address }]
          : [];
      });
      return AddressSearchResponseSchema.parse({
        results: rankExplicitLocality(query.data.q, results).map(
          ({ address, latitude, longitude }) => ({ address, latitude, longitude }),
        ),
      });
    } catch {
      return reply.code(502).send(unavailable);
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
  const fetcher = options.fetch ?? globalThis.fetch;

  app.get('/api/health', async () =>
    HealthResponseSchema.parse({ status: 'ok', database: 'ready' }),
  );
  registerAvailabilityRoute(app, store);
  registerSuggestRoute(app, fetcher);
  registerSearchRoute(app, fetcher);
  registerCoverageRoute(app, store);
};
