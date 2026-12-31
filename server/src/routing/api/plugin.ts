import rateLimit from '@fastify/rate-limit';
import type { FastifyInstance, FastifyPluginAsync, FastifyRequest } from 'fastify';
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
import {
  loadObservedDelayProfiles,
  resolveObservedDelaysPath,
  type ObservedDelayProfiles,
} from '../coverage/observed-delays.ts';
import { resolveDataDirectory } from '../data-directory.ts';
import { normalizeQuery } from '../address-index/address-query.ts';
import { readTimetableStore } from '../timetable-store/read.ts';
import { createRequestGate, type GateTicket } from './request-gate.ts';
import type { TimetableStore } from '../timetable-store/load.ts';
import { resolveAddressIndexPath } from '../address-index/address-index-build.ts';
import { openAddressIndex, type AddressIndex } from '../address-index/address-index-read.ts';
import { isLiveTrafficEnabled, liveTrafficPlugin } from '../../live-traffic/live-traffic-plugin.ts';

export type RoutingPluginOptions = {
  dataDirectory?: string;
  storePath?: string;
  /** Local address index (default `address-index.sqlite` in the data directory). */
  addressIndexPath?: string;
  /** Benchmarks written by the generator (default `access-benchmarks.json` in the data directory). */
  accessBenchmarksPath?: string;
  /** Optional observed delay profiles (`observed-delays.bin` in the data directory). */
  observedDelaysPath?: string;
  /** Feature flag for observed timing (default: `process.env.OBSERVED_TIMING_ENABLED === 'true'`). */
  observedTimingEnabled?: boolean;
  /** Coverage requests allowed per client within the window (default 20 per minute). */
  coverageRateLimit?: { max: number; timeWindow: number };
  /** Feature flag for live traffic (default: `isLiveTrafficEnabled()`). */
  liveTrafficEnabled?: boolean;
};

const DEFAULT_COVERAGE_RATE_LIMIT = { max: 20, timeWindow: 60 * 1000 };
// Requests waiting behind the running calculation; later ones get 503 instead of a long wait.
const COVERAGE_QUEUE_LIMIT = 4;
const COVERAGE_RETRY_AFTER_SECONDS = 5;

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

function registerAvailabilityRoute(
  app: FastifyInstance,
  store: TimetableStore,
  observedTimingAvailable: boolean,
) {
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
      return AvailabilityResponseSchema.parse({
        ...getTravelAvailability(store, includeRail),
        observedTimingAvailable,
      });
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

// Cloud Run's front end appends the caller's address as the last X-Forwarded-For entry; anything
// before it is client-supplied. Without the header, the socket address is the client.
function coverageClientKey(request: FastifyRequest): string {
  const forwarded = request.headers['x-forwarded-for'];
  const last = (Array.isArray(forwarded) ? forwarded.at(-1) : forwarded)?.split(',').at(-1)?.trim();
  return last || request.ip;
}

// statusCode is required so the rate-limit plugin answers 429 instead of 500.
function coverageRateLimitedResponse() {
  return { statusCode: 429, error: 'Too many coverage requests. Try again later.' };
}

async function registerCoverageRoute(
  app: FastifyInstance,
  store: TimetableStore,
  limit: { max: number; timeWindow: number },
  observedDelays: ObservedDelayProfiles | undefined,
) {
  // One coverage request per process: the work is synchronous, so concurrency only multiplies
  // the response, JSON and compression buffers held in memory (512 MiB limit).
  const coverageGate = createRequestGate({ maxQueued: COVERAGE_QUEUE_LIMIT });
  const tickets = new WeakMap<object, GateTicket>();
  const releaseTicket = async (request: object) => tickets.get(request)?.release();

  await app.register(rateLimit, { global: false, keyGenerator: coverageClientKey });
  app.post<{ Body: unknown }>(
    '/api/coverage',
    {
      config: { rateLimit: { ...limit, errorResponseBuilder: coverageRateLimitedResponse } },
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
      if (!ticket) {
        return reply
          .code(503)
          .header('retry-after', String(COVERAGE_RETRY_AFTER_SECONDS))
          .send(ErrorResponseSchema.parse({ error: 'Coverage service is busy. Try again later.' }));
      }
      tickets.set(request, ticket);
      // A blocked event loop can hide the abort from Fastify's hooks; the raw socket close still fires.
      reply.raw.once('close', ticket.release);
      if (!(await ticket.ready) || reply.raw.destroyed) {
        // Client left while queued; nothing to compute.
        ticket.release();
        return reply.code(499).send();
      }
      return calculateCoverage(store, input.data, observedDelays);
    },
  );
}

function openObservedDelays(
  options: RoutingPluginOptions,
  dataDir: string | undefined,
  log: (message: string) => void,
): ObservedDelayProfiles | undefined {
  const enabled = options.observedTimingEnabled ?? process.env.OBSERVED_TIMING_ENABLED === 'true';
  if (!enabled) {
    log('Observed timing disabled by feature flag (set OBSERVED_TIMING_ENABLED=true to enable)');
    return undefined;
  }
  return loadObservedDelayProfiles(
    options.observedDelaysPath ?? resolveObservedDelaysPath(dataDir),
    log,
  );
}

function openIndex(
  app: FastifyInstance,
  options: RoutingPluginOptions,
  dataDir: string | undefined,
): AddressIndex | undefined {
  const index = openAddressIndex(options.addressIndexPath ?? resolveAddressIndexPath(dataDir));
  if (index) {
    app.addHook('onClose', async () => index.close());
  } else {
    app.log.warn('Address index not found; address search returns no results');
  }
  return index;
}

export const routingPlugin: FastifyPluginAsync<RoutingPluginOptions> = async (app, options) => {
  const store = openStore(options, (message) => app.log.info(message));
  const dataDir = options.storePath ? dirname(options.storePath) : options.dataDirectory;
  const index = openIndex(app, options, dataDir);
  const observedDelays = openObservedDelays(options, dataDir, (message) => app.log.info(message));

  app.get('/api/health', async () =>
    HealthResponseSchema.parse({ status: 'ok', database: 'ready' }),
  );
  registerAvailabilityRoute(app, store, Boolean(observedDelays));
  registerAddressRoutes(app, index);
  registerAccessBenchmarkRoute(
    app,
    openAccessBenchmarks(
      options.accessBenchmarksPath ?? resolveAccessBenchmarksPath(dataDir),
      (message) => app.log.warn(message),
    ),
  );
  await registerCoverageRoute(
    app,
    store,
    options.coverageRateLimit ?? DEFAULT_COVERAGE_RATE_LIMIT,
    observedDelays,
  );
  if (options.liveTrafficEnabled ?? isLiveTrafficEnabled()) {
    await app.register(liveTrafficPlugin, { store });
  }
};
