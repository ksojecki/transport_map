import type { Pool } from 'pg';

export type RoadRow = {
  segmentId: string;
  coordinates: [number, number][];
  intensity: number;
  measuredAt: Date;
};

export type UsualBusyRow = { segmentId: string; usualBusy: number };

export type RoadSpeedRow = {
  segmentId: string;
  coordinates: [number, number][];
  speed: number;
  measuredAt: Date;
};

export type UsualSpeedRow = { segmentId: string; usualSpeed: number };

export type DelayRow = {
  provider: string;
  stopId: string;
  delaySec: number;
};

export type LiveTrafficQueries = {
  roads(): Promise<RoadRow[]>;
  usualBusy(): Promise<UsualBusyRow[]>;
  roadSpeeds(): Promise<RoadSpeedRow[]>;
  usualSpeeds(): Promise<UsualSpeedRow[]>;
  delays(): Promise<DelayRow[]>;
};

// measureTime is Warsaw local time without a zone.
const ROADS_SQL = `
SELECT
  traffic.segment_id AS "segmentId",
  segment.payload->'geometry'->'coordinates' AS coordinates,
  (traffic.payload->>'intensity')::double precision AS intensity,
  ((traffic.payload->>'measureTime')::timestamp AT TIME ZONE 'Europe/Warsaw') AS "measuredAt"
FROM tristar_traffic_intensities AS traffic
JOIN tristar_road_segments AS segment ON segment.segment_id = traffic.segment_id
WHERE traffic.observed_at = (SELECT max(observed_at) FROM tristar_traffic_intensities)
  AND segment.payload->'geometry'->>'type' = 'LineString'
  AND traffic.payload->>'intensity' IS NOT NULL
  AND traffic.payload->>'measureTime' IS NOT NULL
`;

const USUAL_BUSY_SQL = `
SELECT
  segment_id AS "segmentId",
  percentile_cont(0.95) WITHIN GROUP (ORDER BY (payload->>'intensity')::double precision) AS "usualBusy"
FROM tristar_traffic_intensities
WHERE observed_at > now() - interval '14 days'
  AND payload->>'intensity' IS NOT NULL
GROUP BY segment_id
HAVING count(*) >= 100
`;

// Speeds are stored only on change, so the reading's age is that of the last poll, which writes intensities every time.
// shortcut: a road missing from the feed stays current for up to 2 hours after its last change, until the collector stores when it last saw each road.
const ROAD_SPEEDS_SQL = `
SELECT
  segment.segment_id AS "segmentId",
  segment.payload->'geometry'->'coordinates' AS coordinates,
  latest.speed,
  (SELECT max(observed_at) FROM tristar_traffic_intensities) AS "measuredAt"
FROM tristar_road_segments AS segment
JOIN LATERAL (
  SELECT speed, observed_at
  FROM tristar_traffic_speeds
  WHERE segment_id = segment.segment_id
  ORDER BY observed_at DESC
  LIMIT 1
) AS latest ON latest.observed_at > now() - interval '2 hours'
WHERE segment.payload->'geometry'->>'type' = 'LineString'
  AND (SELECT max(observed_at) FROM tristar_traffic_intensities) IS NOT NULL
`;

// Segments with a constant speed, or one that only switches between preset values (50/100), carry no live signal.
const USUAL_SPEEDS_SQL = `
SELECT
  segment_id AS "segmentId",
  percentile_cont(0.85) WITHIN GROUP (ORDER BY speed) AS "usualSpeed"
FROM tristar_traffic_speeds
WHERE observed_at > now() - interval '14 days'
GROUP BY segment_id
HAVING count(DISTINCT speed) >= 4
`;

// The newest update per trip is picked before filtering, so a later TRIP_CANCELED row hides older delays; its lowest stop_sequence is the trip's position.
const DELAYS_SQL = `
SELECT DISTINCT ON (provider, service_date, trip_id)
  provider,
  stop_id AS "stopId",
  coalesce(arrival_delay_sec, departure_delay_sec) AS "delaySec"
FROM (
  SELECT *, max(last_seen_at) OVER (PARTITION BY provider, service_date, trip_id) AS newest_seen_at
  FROM gtfs_rt_trip_updates
  WHERE service_date >= (now() AT TIME ZONE 'Europe/Warsaw')::date - 1
    AND last_seen_at > now() - interval '5 minutes'
) AS updates
WHERE last_seen_at = newest_seen_at
  AND schedule_relationship = 'SCHEDULED'
  AND coalesce(arrival_delay_sec, departure_delay_sec) IS NOT NULL
ORDER BY provider, service_date, trip_id, stop_sequence
`;

export function createLiveTrafficQueries(database: Pick<Pool, 'query'>): LiveTrafficQueries {
  return {
    roads: async () => (await database.query<RoadRow>(ROADS_SQL)).rows,
    usualBusy: async () => (await database.query<UsualBusyRow>(USUAL_BUSY_SQL)).rows,
    roadSpeeds: async () => (await database.query<RoadSpeedRow>(ROAD_SPEEDS_SQL)).rows,
    usualSpeeds: async () => (await database.query<UsualSpeedRow>(USUAL_SPEEDS_SQL)).rows,
    delays: async () => (await database.query<DelayRow>(DELAYS_SQL)).rows,
  };
}
