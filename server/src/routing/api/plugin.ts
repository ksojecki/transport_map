import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import {
  AccessBenchmarkQuerySchema,
  AccessBenchmarkResponseSchema,
  AccessBenchmarksSchema,
  AddressSearchQuerySchema,
  AddressSearchResponseSchema,
  AvailabilityResponseSchema,
  CoverageRequestSchema,
  ErrorResponseSchema,
  HealthResponseSchema,
  pickAccessBenchmark,
  type AccessBenchmarks,
} from '@ksojecki/transport-heat-map-shared';
import { calculateCoverage, getTravelAvailability } from '../coverage/coverage.ts';
import { resolveDataDirectory } from '../data-directory.ts';
import { normalizeQuery } from '../address-index/address-query.ts';
import { readTimetableStore } from '../timetable-store/read.ts';
import { createRequestGate, type GateTicket } from './request-gate.ts';
import type { TimetableStore } from '../timetable-store/load.ts';
import { resolveAddressIndexPath } from '../address-index/address-index-build.ts';
import { openAddressIndex, type AddressIndex } from '../address-index/address-index-read.ts';

export type RoutingPluginOptions = {
  dataDirectory?: string;
  storePath?: string;
  /** Local address index (default `address-index.sqlite` in the data directory). */
  addressIndexPath?: string;
  /** Benchmarks written by the generator (default `access-benchmarks.json` in the data directory). */
  accessBenchmarksPath?: string;
};

const ACCESS_BENCHMARKS_FILE = 'access-benchmarks.json';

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

function resolveAccessBenchmarksPath(directory = resolveDataDirectory()): string {
  return join(directory, ACCESS_BENCHMARKS_FILE);
}

// Optional like the address index: a missing or invalid file only disables the route.
function openAccessBenchmarks(
  path: string,
  log: (message: string) => void,
): AccessBenchmarks | undefined {
  if (!existsSync(path)) {
    log(`Access benchmarks not found at ${path}; /api/access-benchmarks returns 404`);
    return undefined;
  }
  try {
    return AccessBenchmarksSchema.parse(JSON.parse(readFileSync(path, 'utf8')));
  } catch {
    log(`Access benchmarks at ${path} are invalid; /api/access-benchmarks returns 404`);
    return undefined;
  }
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

function registerAddressRoutes(app: FastifyInstance, index: AddressIndex | undefined) {
  for (const route of ['suggest', 'search']) {
    app.get<{ Querystring: { q?: string } }>(`/api/addresses/${route}`, async (request, reply) => {
      const query = AddressSearchQuerySchema.safeParse(request.query);
      if (!query.success) {
        return reply.code(400).send(invalidQuery);
      }
      const results = index?.search(normalizeQuery(query.data.q), 5) ?? [];
      return AddressSearchResponseSchema.parse({ results });
    });
  }
}

function registerAccessBenchmarkRoute(
  app: FastifyInstance,
  benchmarks: AccessBenchmarks | undefined,
) {
  app.get<{
    Querystring: { journeyLimit?: string; walkMinutes?: string; includeTransfers?: string };
  }>('/api/access-benchmarks', async (request, reply) => {
    const query = AccessBenchmarkQuerySchema.safeParse(request.query);
    if (!query.success) {
      return reply
        .code(400)
        .send(ErrorResponseSchema.parse({ error: 'Invalid access benchmark request' }));
    }
    const picked = benchmarks && pickAccessBenchmark(benchmarks, query.data);
    if (!picked) {
      return reply
        .code(404)
        .send(ErrorResponseSchema.parse({ error: 'No access benchmark for this variant' }));
    }
    return AccessBenchmarkResponseSchema.parse(picked);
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
  const index = openAddressIndex(
    options.addressIndexPath ??
      resolveAddressIndexPath(
        options.storePath ? dirname(options.storePath) : options.dataDirectory,
      ),
  );
  if (index) {
    app.addHook('onClose', async () => index.close());
  } else {
    app.log.warn('Address index not found; address search returns no results');
  }

  app.get('/api/health', async () =>
    HealthResponseSchema.parse({ status: 'ok', database: 'ready' }),
  );
  registerAvailabilityRoute(app, store);
  registerAddressRoutes(app, index);
  registerAccessBenchmarkRoute(
    app,
    openAccessBenchmarks(
      options.accessBenchmarksPath ??
        resolveAccessBenchmarksPath(
          options.storePath ? dirname(options.storePath) : options.dataDirectory,
        ),
      (message) => app.log.warn(message),
    ),
  );
  registerCoverageRoute(app, store);
};
