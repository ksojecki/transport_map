import { runSequentially } from '../sequential.ts';
import type { QueryExecutor } from './db.ts';

export interface Migration {
  readonly id: string;
  readonly sql: string;
}

const CREATE_SCHEMA_MIGRATIONS_SQL = `
CREATE TABLE IF NOT EXISTS schema_migrations (
  id TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
`;

const GTFS_RT_TABLES_SQL = `
CREATE TABLE IF NOT EXISTS gtfs_rt_trip_updates (
  provider TEXT NOT NULL,
  service_date DATE NOT NULL,
  trip_id TEXT NOT NULL,
  stop_id TEXT NOT NULL,
  stop_sequence INTEGER NOT NULL,
  route_id TEXT,
  arrival_delay_sec INTEGER,
  departure_delay_sec INTEGER,
  schedule_relationship TEXT NOT NULL DEFAULT 'SCHEDULED',
  first_seen_at TIMESTAMPTZ NOT NULL,
  last_seen_at TIMESTAMPTZ NOT NULL,
  observation_count INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (provider, service_date, trip_id, stop_id, stop_sequence)
);

CREATE INDEX IF NOT EXISTS idx_gtfs_rt_trip_updates_last_seen
  ON gtfs_rt_trip_updates (last_seen_at);

CREATE INDEX IF NOT EXISTS idx_gtfs_rt_trip_updates_bucket_lookup
  ON gtfs_rt_trip_updates (provider, route_id, stop_id, service_date);

CREATE TABLE IF NOT EXISTS gtfs_rt_poll_runs (
  id BIGSERIAL PRIMARY KEY,
  provider TEXT NOT NULL,
  polled_at TIMESTAMPTZ NOT NULL,
  http_status INTEGER,
  entity_count INTEGER NOT NULL DEFAULT 0,
  observation_count INTEGER NOT NULL DEFAULT 0,
  duration_ms INTEGER NOT NULL,
  status TEXT NOT NULL,
  error_message TEXT
);

CREATE INDEX IF NOT EXISTS idx_gtfs_rt_poll_runs_provider_time
  ON gtfs_rt_poll_runs (provider, polled_at DESC);

CREATE INDEX IF NOT EXISTS idx_gtfs_rt_poll_runs_polled_at
  ON gtfs_rt_poll_runs (polled_at);
`;

const TRISTAR_TABLES_SQL = `
CREATE TABLE IF NOT EXISTS tristar_road_segments (
  segment_id TEXT PRIMARY KEY,
  name TEXT,
  payload JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS tristar_weather_stations (
  station_id TEXT PRIMARY KEY,
  name TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  payload JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS tristar_traffic_intensities (
  id BIGSERIAL PRIMARY KEY,
  observed_at TIMESTAMPTZ NOT NULL,
  segment_id TEXT NOT NULL,
  payload JSONB NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tristar_traffic_intensities_observed
  ON tristar_traffic_intensities (observed_at);

CREATE INDEX IF NOT EXISTS idx_tristar_traffic_intensities_segment_time
  ON tristar_traffic_intensities (segment_id, observed_at DESC);

CREATE TABLE IF NOT EXISTS tristar_road_messages (
  id BIGSERIAL PRIMARY KEY,
  observed_at TIMESTAMPTZ NOT NULL,
  message_id TEXT NOT NULL,
  payload JSONB NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tristar_road_messages_observed
  ON tristar_road_messages (observed_at);

CREATE TABLE IF NOT EXISTS tristar_weather_readings (
  id BIGSERIAL PRIMARY KEY,
  observed_at TIMESTAMPTZ NOT NULL,
  station_id TEXT NOT NULL,
  payload JSONB NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tristar_weather_readings_observed
  ON tristar_weather_readings (observed_at);
`;

const GTFS_RT_TRIP_ID_BACKFILL_SQL = `
INSERT INTO gtfs_rt_trip_updates AS stored (
  provider, service_date, trip_id, stop_id, stop_sequence, route_id,
  arrival_delay_sec, departure_delay_sec, schedule_relationship,
  first_seen_at, last_seen_at, observation_count
)
SELECT DISTINCT ON (trip_id, stop_id, stop_sequence)
  provider, to_date(substring(trip_id from '^.+(20[0-9]{6})[0-9]{4}_'), 'YYYYMMDD'),
  trip_id, stop_id, stop_sequence, route_id,
  arrival_delay_sec, departure_delay_sec, schedule_relationship,
  first_seen_at, last_seen_at, observation_count
FROM gtfs_rt_trip_updates
WHERE provider = 'gdansk'
  AND service_date <> to_date(substring(trip_id from '^.+(20[0-9]{6})[0-9]{4}_'), 'YYYYMMDD')
ORDER BY trip_id, stop_id, stop_sequence, last_seen_at DESC
ON CONFLICT (provider, service_date, trip_id, stop_id, stop_sequence)
DO UPDATE SET
  arrival_delay_sec = CASE
    WHEN COALESCE(EXCLUDED.arrival_delay_sec, EXCLUDED.departure_delay_sec) IS NOT NULL
      AND (
        EXCLUDED.last_seen_at > stored.last_seen_at
        OR COALESCE(stored.arrival_delay_sec, stored.departure_delay_sec) IS NULL
      )
      THEN EXCLUDED.arrival_delay_sec
    ELSE stored.arrival_delay_sec
  END,
  departure_delay_sec = CASE
    WHEN COALESCE(EXCLUDED.arrival_delay_sec, EXCLUDED.departure_delay_sec) IS NOT NULL
      AND (
        EXCLUDED.last_seen_at > stored.last_seen_at
        OR COALESCE(stored.arrival_delay_sec, stored.departure_delay_sec) IS NULL
      )
      THEN EXCLUDED.departure_delay_sec
    ELSE stored.departure_delay_sec
  END,
  schedule_relationship = CASE WHEN EXCLUDED.last_seen_at > stored.last_seen_at THEN EXCLUDED.schedule_relationship ELSE stored.schedule_relationship END,
  first_seen_at = LEAST(stored.first_seen_at, EXCLUDED.first_seen_at),
  last_seen_at = GREATEST(stored.last_seen_at, EXCLUDED.last_seen_at),
  observation_count = stored.observation_count + EXCLUDED.observation_count;

DELETE FROM gtfs_rt_trip_updates
WHERE provider = 'gdansk'
  AND service_date <> to_date(substring(trip_id from '^.+(20[0-9]{6})[0-9]{4}_'), 'YYYYMMDD');

UPDATE gtfs_rt_trip_updates
SET route_id = CASE provider
  WHEN 'gdansk' THEN substring(trip_id from '^(.+)20[0-9]{6}[0-9]{4}_')
  WHEN 'gdynia' THEN substring(trip_id from '^([0-9]+)_')
END
WHERE route_id IS NULL;
`;

const TRISTAR_TRAFFIC_SPEEDS_SQL = `
CREATE TABLE IF NOT EXISTS tristar_traffic_speeds (
  id BIGSERIAL PRIMARY KEY,
  observed_at TIMESTAMPTZ NOT NULL,
  segment_id TEXT NOT NULL,
  speed DOUBLE PRECISION NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tristar_traffic_speeds_observed
  ON tristar_traffic_speeds (observed_at);

CREATE INDEX IF NOT EXISTS idx_tristar_traffic_speeds_segment_time
  ON tristar_traffic_speeds (segment_id, observed_at DESC);
`;

// last_seen_at stays unindexed: every poll updates it, so an index on it bloats past the table itself.
const DROP_TRIP_UPDATES_LAST_SEEN_INDEX_SQL = `
DROP INDEX IF EXISTS idx_gtfs_rt_trip_updates_last_seen;
`;

export const MIGRATIONS: readonly Migration[] = [
  { id: '001_gtfs_rt_tables', sql: GTFS_RT_TABLES_SQL },
  { id: '002_tristar_tables', sql: TRISTAR_TABLES_SQL },
  { id: '003_gtfs_rt_trip_id_backfill', sql: GTFS_RT_TRIP_ID_BACKFILL_SQL },
  { id: '004_drop_trip_updates_last_seen_index', sql: DROP_TRIP_UPDATES_LAST_SEEN_INDEX_SQL },
  { id: '005_tristar_traffic_speeds', sql: TRISTAR_TRAFFIC_SPEEDS_SQL },
];

export async function runMigrations(executor: QueryExecutor): Promise<string[]> {
  await executor.query(CREATE_SCHEMA_MIGRATIONS_SQL);
  const existing = await executor.query<{ id: string }>('SELECT id FROM schema_migrations');
  const appliedIds = new Set(existing.rows.map((row) => row.id));
  const pending = MIGRATIONS.filter((migration) => !appliedIds.has(migration.id));

  await runSequentially(pending, async (migration) => {
    await executor.query(migration.sql);
    await executor.query('INSERT INTO schema_migrations (id) VALUES ($1) ON CONFLICT DO NOTHING', [
      migration.id,
    ]);
  });

  return pending.map((migration) => migration.id);
}
