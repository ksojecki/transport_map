import Database from 'better-sqlite3';
import type { FastifyPluginAsync } from 'fastify';
import { dirname, join } from 'node:path';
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
import { readTimetableStore } from './timetable-store-file.ts';
import { createRequestGate, type GateTicket } from './request-gate.ts';

export type RoutingPluginOptions = {
  dataDirectory?: string;
  databasePath?: string;
  storePath?: string;
  fetch?: typeof globalThis.fetch;
};

type AddressResult = { address: string; latitude: number; longitude: number };
const bounded = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
const unavailable = ErrorResponseSchema.parse({ error: 'Address provider unavailable' });
const invalidQuery = ErrorResponseSchema.parse({ error: 'q must contain 3 to 200 characters' });

function openData(options: RoutingPluginOptions, warn: (message: string) => void) {
  const databasePath =
    options.databasePath ?? join(options.dataDirectory ?? resolveDataDirectory(), 'gtfs.sqlite');
  const db = new Database(databasePath, { readonly: true, fileMustExist: true });
  try {
    const storePath = options.storePath ?? join(dirname(databasePath), 'timetable.bin');
    return { db, store: readTimetableStore(db, storePath, warn) };
  } catch (error) {
    db.close();
    throw error;
  }
}

// oxlint-disable-next-line max-lines-per-function -- Route registration keeps database lifecycle and endpoint behavior together.
export const routingPlugin: FastifyPluginAsync<RoutingPluginOptions> = async (app, options) => {
  const { db, store } = openData(options, (message) => app.log.warn(message));
  const fetcher = options.fetch ?? globalThis.fetch;
  app.addHook('onClose', async () => db.close());

  app.get('/api/health', async () =>
    HealthResponseSchema.parse({ status: 'ok', database: 'ready' }),
  );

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
      return AvailabilityResponseSchema.parse(getTravelAvailability(db, includeRail));
    },
  );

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
      const payload = (await response.json()) as {
        features?: Array<{
          properties?: Record<string, string>;
          geometry?: { coordinates?: number[] };
        }>;
      };
      const results: AddressResult[] = (payload.features ?? []).flatMap((feature) => {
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
      return AddressSearchResponseSchema.parse({ results });
    } catch {
      return reply.code(502).send(unavailable);
    }
  });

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
      return calculateCoverage(db, input.data, store);
    },
  );
};
