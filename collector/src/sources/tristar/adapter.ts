import { PLACE_BOUNDARIES, placeContains } from '@ksojecki/transport-heat-map-shared/places';
import { z } from 'zod';
import { runSequentially } from '../../sequential.ts';
import type { QueryExecutor } from '../../storage/db.ts';
import type { FetchLike } from '../gtfs-rt/adapter.ts';

export interface TristarConfig {
  readonly baseUrl: string;
  readonly timeoutMs: number;
}

export interface TristarSyncResult {
  readonly ok: boolean;
  readonly segmentsCount: number;
  readonly stationsCount: number;
  readonly durationMs: number;
  readonly errorMessage: string | null;
}

export interface TristarPollResult {
  readonly ok: boolean;
  readonly trafficCount: number;
  readonly messagesCount: number;
  readonly weatherCount: number;
  readonly speedsCount: number;
  readonly durationMs: number;
  readonly errorMessage: string | null;
}

const RecordSchema = z.record(z.string(), z.unknown());
const PayloadListSchema = z.union([
  z.array(RecordSchema),
  z.object({ features: z.array(RecordSchema) }).transform((obj) => obj.features),
  z.object({ data: z.array(RecordSchema) }).transform((obj) => obj.data),
  z.object({ items: z.array(RecordSchema) }).transform((obj) => obj.items),
  z.object({ road_segments: z.array(RecordSchema) }).transform((obj) => obj.road_segments),
  z.object({ weatherStations: z.array(RecordSchema) }).transform((obj) => obj.weatherStations),
]);

const PointLocationSchema = z.object({ coordinates: z.tuple([z.number(), z.number()]) });

const SegmentGeometrySchema = z.object({
  geometry: z.object({
    type: z.literal('LineString'),
    coordinates: z.array(z.tuple([z.number(), z.number()])),
  }),
});

const GDANSK_PLACE = PLACE_BOUNDARIES.places.find(
  (place) => place.name === 'Gdańsk' && place.kind === 'town',
);

const UPSERT_SEGMENT_SQL = `
INSERT INTO tristar_road_segments (segment_id, name, payload, updated_at)
VALUES ($1, $2, $3::jsonb, $4::timestamptz)
ON CONFLICT (segment_id) DO UPDATE SET
  name = EXCLUDED.name,
  payload = EXCLUDED.payload,
  updated_at = EXCLUDED.updated_at;
`;

const UPSERT_STATION_SQL = `
INSERT INTO tristar_weather_stations (station_id, name, latitude, longitude, payload, updated_at)
VALUES ($1, $2, $3, $4, $5::jsonb, $6::timestamptz)
ON CONFLICT (station_id) DO UPDATE SET
  name = EXCLUDED.name,
  latitude = EXCLUDED.latitude,
  longitude = EXCLUDED.longitude,
  payload = EXCLUDED.payload,
  updated_at = EXCLUDED.updated_at;
`;

const INSERT_TRAFFIC_SQL = `
INSERT INTO tristar_traffic_intensities (observed_at, segment_id, payload)
VALUES ($1::timestamptz, $2, $3::jsonb);
`;

// Writes a speed only when it differs from the segment's latest stored speed.
const INSERT_SPEED_IF_CHANGED_SQL = `
INSERT INTO tristar_traffic_speeds (observed_at, segment_id, speed)
SELECT $1::timestamptz, $2::text, $3::double precision
WHERE $3::double precision IS DISTINCT FROM (SELECT speed FROM tristar_traffic_speeds WHERE segment_id = $2::text ORDER BY observed_at DESC LIMIT 1);
`;

const SELECT_SEGMENT_GEOMETRIES_SQL = `SELECT segment_id, payload FROM tristar_road_segments`;

const INSERT_MESSAGE_SQL = `
INSERT INTO tristar_road_messages (observed_at, message_id, payload)
VALUES ($1::timestamptz, $2, $3::jsonb);
`;

const INSERT_WEATHER_READING_SQL = `
INSERT INTO tristar_weather_readings (observed_at, station_id, payload)
VALUES ($1::timestamptz, $2, $3::jsonb);
`;

function extractStringField(
  record: Record<string, unknown>,
  keys: readonly string[],
): string | null {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim().length > 0) {
      return value.trim();
    }
    if (typeof value === 'number' && Number.isFinite(value)) {
      return String(value);
    }
  }
  return null;
}

function extractNumberField(
  record: Record<string, unknown>,
  keys: readonly string[],
): number | null {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value;
    }
  }
  return null;
}

async function fetchTristarEndpoint(
  config: TristarConfig,
  endpoint: string,
  fetchFn: FetchLike,
  allowEmptyBody = false,
): Promise<Record<string, unknown>[]> {
  const response = await fetchFn(`${config.baseUrl}/${endpoint}`, {
    signal: AbortSignal.timeout(config.timeoutMs),
  });
  if (!response.ok) {
    throw new Error(`TRISTAR ${endpoint} returned HTTP ${response.status}`);
  }
  const body = await response.text();
  if (body.trim().length === 0) {
    // `messages` answers 200 with an empty body when there is nothing to report.
    if (allowEmptyBody) {
      return [];
    }
    throw new Error(`TRISTAR ${endpoint} returned an empty body`);
  }
  return PayloadListSchema.parse(JSON.parse(body));
}

function isInsideGdansk(coordinates: Array<[number, number]>): boolean {
  return (
    GDANSK_PLACE !== undefined &&
    coordinates.some(([longitude, latitude]) =>
      placeContains(PLACE_BOUNDARIES, GDANSK_PLACE, { latitude, longitude }),
    )
  );
}

async function loadGdanskSegmentIds(executor: QueryExecutor): Promise<Set<string>> {
  const result = await executor.query<{ segment_id: string; payload: unknown }>(
    SELECT_SEGMENT_GEOMETRIES_SQL,
  );
  const segmentIds = new Set<string>();
  for (const row of result.rows) {
    const geometry = SegmentGeometrySchema.safeParse(row.payload);
    if (geometry.success && isInsideGdansk(geometry.data.geometry.coordinates)) {
      segmentIds.add(row.segment_id);
    }
  }
  return segmentIds;
}

function errorToMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export async function syncTristarReference(
  config: TristarConfig,
  executor: QueryExecutor,
  fetchFn: FetchLike = fetch,
  now: () => Date = () => new Date(),
): Promise<TristarSyncResult> {
  const startedAt = Date.now();
  const updatedAt = now().toISOString();

  try {
    const [segments, stations] = await Promise.all([
      fetchTristarEndpoint(config, 'road_segments', fetchFn),
      fetchTristarEndpoint(config, 'weather_stations', fetchFn),
    ]);

    await runSequentially(segments, async (item, index) => {
      const id = extractStringField(item, ['id', 'segmentId', 'segment_id']) ?? `segment-${index}`;
      const name = extractStringField(item, ['name', 'street', 'label']);
      await executor.query(UPSERT_SEGMENT_SQL, [id, name, JSON.stringify(item), updatedAt]);
    });

    await runSequentially(stations, async (item, index) => {
      const id = extractStringField(item, ['id', 'stationId', 'station_id']) ?? `station-${index}`;
      const name = extractStringField(item, ['name', 'street', 'label']);
      const point = PointLocationSchema.safeParse(item.location);
      const lat =
        extractNumberField(item, ['latitude', 'lat']) ??
        (point.success ? point.data.coordinates[1] : null);
      const lon =
        extractNumberField(item, ['longitude', 'lon', 'lng']) ??
        (point.success ? point.data.coordinates[0] : null);
      await executor.query(UPSERT_STATION_SQL, [
        id,
        name,
        lat,
        lon,
        JSON.stringify(item),
        updatedAt,
      ]);
    });

    return {
      ok: true,
      segmentsCount: segments.length,
      stationsCount: stations.length,
      durationMs: Date.now() - startedAt,
      errorMessage: null,
    };
  } catch (error) {
    return {
      ok: false,
      segmentsCount: 0,
      stationsCount: 0,
      durationMs: Date.now() - startedAt,
      errorMessage: errorToMessage(error),
    };
  }
}

export async function pollTristarMeasurements(
  config: TristarConfig,
  executor: QueryExecutor,
  fetchFn: FetchLike = fetch,
  now: () => Date = () => new Date(),
): Promise<TristarPollResult> {
  const startedAt = Date.now();
  const observedAt = now().toISOString();

  try {
    const [traffic, speeds, messages, weather] = await Promise.all([
      fetchTristarEndpoint(config, 'traffic_intensities', fetchFn),
      fetchTristarEndpoint(config, 'traffic_speeds', fetchFn),
      fetchTristarEndpoint(config, 'messages', fetchFn, true),
      fetchTristarEndpoint(config, 'weather_stations_data', fetchFn),
    ]);

    await runSequentially(traffic, async (item, index) => {
      const id =
        extractStringField(item, ['roadSegmentId', 'segmentId', 'segment_id', 'id']) ??
        `segment-${index}`;
      await executor.query(INSERT_TRAFFIC_SQL, [observedAt, id, JSON.stringify(item)]);
    });

    await runSequentially(messages, async (item, index) => {
      const id = extractStringField(item, ['id', 'messageId', 'message_id']) ?? `message-${index}`;
      await executor.query(INSERT_MESSAGE_SQL, [observedAt, id, JSON.stringify(item)]);
    });

    await runSequentially(weather, async (item, index) => {
      const id =
        extractStringField(item, ['weatherStationId', 'id', 'stationId', 'station_id']) ??
        `station-${index}`;
      await executor.query(INSERT_WEATHER_READING_SQL, [observedAt, id, JSON.stringify(item)]);
    });

    const gdanskSegmentIds = await loadGdanskSegmentIds(executor);
    const speedInsertResults = await runSequentially(speeds, async (item) => {
      const segmentId = extractStringField(item, ['roadSegmentId', 'segmentId', 'segment_id']);
      const speed = extractNumberField(item, ['speed']);
      if (segmentId === null || speed === null || !gdanskSegmentIds.has(segmentId)) {
        return 0;
      }
      const result = await executor.query(INSERT_SPEED_IF_CHANGED_SQL, [
        observedAt,
        segmentId,
        Math.round(speed * 10) / 10,
      ]);
      return result.rowCount ?? 0;
    });
    const speedsCount = speedInsertResults.reduce((sum, inserted) => sum + inserted, 0);

    return {
      ok: true,
      trafficCount: traffic.length,
      messagesCount: messages.length,
      weatherCount: weather.length,
      speedsCount,
      durationMs: Date.now() - startedAt,
      errorMessage: null,
    };
  } catch (error) {
    return {
      ok: false,
      trafficCount: 0,
      messagesCount: 0,
      weatherCount: 0,
      speedsCount: 0,
      durationMs: Date.now() - startedAt,
      errorMessage: errorToMessage(error),
    };
  }
}
