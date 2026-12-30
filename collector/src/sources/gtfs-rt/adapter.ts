import { runSequentially } from '../../sequential.ts';
import type { QueryExecutor } from '../../storage/db.ts';
import type { GtfsRtFeedConfig } from './feeds.ts';
import { parseTripUpdatesFeed, type TripUpdateObservation } from './parse.ts';

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface GtfsRtPollResult {
  readonly provider: string;
  readonly ok: boolean;
  readonly httpStatus: number | null;
  readonly entityCount: number;
  readonly observationCount: number;
  readonly durationMs: number;
  readonly errorMessage: string | null;
}

const UPSERT_CHUNK_SIZE = 250;

const UPSERT_SQL = `
INSERT INTO gtfs_rt_trip_updates (
  provider,
  service_date,
  trip_id,
  stop_id,
  stop_sequence,
  route_id,
  arrival_delay_sec,
  departure_delay_sec,
  schedule_relationship,
  first_seen_at,
  last_seen_at,
  observation_count
)
SELECT
  t.provider,
  t.service_date::date,
  t.trip_id,
  t.stop_id,
  t.stop_sequence,
  t.route_id,
  t.arrival_delay_sec,
  t.departure_delay_sec,
  t.schedule_relationship,
  $10::timestamptz,
  $10::timestamptz,
  1
FROM UNNEST(
  $1::text[],
  $2::text[],
  $3::text[],
  $4::text[],
  $5::integer[],
  $6::text[],
  $7::integer[],
  $8::integer[],
  $9::text[]
) AS t(
  provider,
  service_date,
  trip_id,
  stop_id,
  stop_sequence,
  route_id,
  arrival_delay_sec,
  departure_delay_sec,
  schedule_relationship
)
ON CONFLICT (provider, service_date, trip_id, stop_id, stop_sequence)
DO UPDATE SET
  route_id = COALESCE(EXCLUDED.route_id, gtfs_rt_trip_updates.route_id),
  arrival_delay_sec = CASE
    WHEN EXCLUDED.arrival_delay_sec IS NOT NULL OR EXCLUDED.departure_delay_sec IS NOT NULL
      THEN EXCLUDED.arrival_delay_sec
    ELSE gtfs_rt_trip_updates.arrival_delay_sec
  END,
  departure_delay_sec = CASE
    WHEN EXCLUDED.arrival_delay_sec IS NOT NULL OR EXCLUDED.departure_delay_sec IS NOT NULL
      THEN EXCLUDED.departure_delay_sec
    ELSE gtfs_rt_trip_updates.departure_delay_sec
  END,
  schedule_relationship = EXCLUDED.schedule_relationship,
  last_seen_at = EXCLUDED.last_seen_at,
  observation_count = gtfs_rt_trip_updates.observation_count + 1;
`;

const INSERT_POLL_RUN_SQL = `
INSERT INTO gtfs_rt_poll_runs (
  provider,
  polled_at,
  http_status,
  entity_count,
  observation_count,
  duration_ms,
  status,
  error_message
) VALUES ($1, $2, $3, $4, $5, $6, $7, $8);
`;

function chunkObservations(
  observations: readonly TripUpdateObservation[],
): TripUpdateObservation[][] {
  const chunks: TripUpdateObservation[][] = [];
  for (let i = 0; i < observations.length; i += UPSERT_CHUNK_SIZE) {
    chunks.push(observations.slice(i, i + UPSERT_CHUNK_SIZE));
  }
  return chunks;
}

export async function upsertTripObservations(
  executor: QueryExecutor,
  observations: readonly TripUpdateObservation[],
  observedAt: Date,
): Promise<void> {
  const chunks = chunkObservations(observations);
  const isoTimestamp = observedAt.toISOString();

  await runSequentially(chunks, async (chunk) => {
    await executor.query(UPSERT_SQL, [
      chunk.map((item) => item.provider),
      chunk.map((item) => item.serviceDate),
      chunk.map((item) => item.tripId),
      chunk.map((item) => item.stopId),
      chunk.map((item) => item.stopSequence),
      chunk.map((item) => item.routeId),
      chunk.map((item) => item.arrivalDelaySec),
      chunk.map((item) => item.departureDelaySec),
      chunk.map((item) => item.scheduleRelationship),
      isoTimestamp,
    ]);
  });
}

async function recordPollRun(
  executor: QueryExecutor,
  result: GtfsRtPollResult,
  polledAt: Date,
): Promise<void> {
  await executor.query(INSERT_POLL_RUN_SQL, [
    result.provider,
    polledAt.toISOString(),
    result.httpStatus,
    result.entityCount,
    result.observationCount,
    result.durationMs,
    result.ok ? 'ok' : 'error',
    result.errorMessage,
  ]);
}

function errorToMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function fetchAndStoreFeed(
  feed: GtfsRtFeedConfig,
  executor: QueryExecutor,
  fetchFn: FetchLike,
  polledAt: Date,
  startedAt: number,
): Promise<GtfsRtPollResult> {
  const response = await fetchFn(feed.url, { signal: AbortSignal.timeout(feed.timeoutMs) });
  if (!response.ok) {
    throw Object.assign(new Error(`HTTP ${response.status} from ${feed.provider}`), {
      httpStatus: response.status,
    });
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  const parsed = parseTripUpdatesFeed(feed.provider, bytes, polledAt);
  await upsertTripObservations(executor, parsed.observations, polledAt);
  return {
    provider: feed.provider,
    ok: true,
    httpStatus: response.status,
    entityCount: parsed.entityCount,
    observationCount: parsed.observations.length,
    durationMs: Date.now() - startedAt,
    errorMessage: null,
  };
}

function extractHttpStatus(error: unknown): number | null {
  if (typeof error === 'object' && error !== null && 'httpStatus' in error) {
    const status = (error as { httpStatus: unknown }).httpStatus;
    return typeof status === 'number' ? status : null;
  }
  return null;
}

export async function pollGtfsRtFeed(
  feed: GtfsRtFeedConfig,
  executor: QueryExecutor,
  fetchFn: FetchLike = fetch,
  now: () => Date = () => new Date(),
): Promise<GtfsRtPollResult> {
  const startedAt = Date.now();
  const polledAt = now();

  try {
    const result = await fetchAndStoreFeed(feed, executor, fetchFn, polledAt, startedAt);
    await recordPollRun(executor, result, polledAt);
    return result;
  } catch (error) {
    const result: GtfsRtPollResult = {
      provider: feed.provider,
      ok: false,
      httpStatus: extractHttpStatus(error),
      entityCount: 0,
      observationCount: 0,
      durationMs: Date.now() - startedAt,
      errorMessage: errorToMessage(error),
    };
    await recordPollRun(executor, result, polledAt).catch(() => undefined);
    return result;
  }
}

export async function pollAllGtfsRtFeeds(
  feeds: readonly GtfsRtFeedConfig[],
  executor: QueryExecutor,
  fetchFn: FetchLike = fetch,
  now: () => Date = () => new Date(),
): Promise<GtfsRtPollResult[]> {
  return Promise.all(feeds.map((feed) => pollGtfsRtFeed(feed, executor, fetchFn, now)));
}
