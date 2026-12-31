import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { polishHolidays } from '@ksojecki/transport-heat-map-shared';
import type { QueryExecutor } from '../storage/db.ts';
import {
  serializeObservedDelays,
  type ObservedDayType,
  type ObservedDelayBucket,
} from './format.ts';

export interface ExportOptions {
  readonly lookbackDays: number;
  readonly minSamples: number;
}

interface AggregatedRow {
  provider: string;
  route_id: string;
  stop_id: string;
  day_type: ObservedDayType;
  time_bucket: number;
  p50_delay_sec: number;
  p85_delay_sec: number;
  cancel_rate: number;
  sample_count: number;
}

const AGGREGATE_DELAYS_SQL = `
SELECT
  provider,
  route_id,
  stop_id,
  CASE
    WHEN service_date = ANY($3::date[]) OR EXTRACT(ISODOW FROM service_date) = 7 THEN 'sunday'
    WHEN EXTRACT(ISODOW FROM service_date) = 6 THEN 'saturday'
    ELSE 'workday'
  END AS day_type,
  FLOOR(
    EXTRACT(
      EPOCH FROM (
        (
          last_seen_at
          - make_interval(secs => COALESCE(departure_delay_sec, arrival_delay_sec, 0))
        ) AT TIME ZONE 'Europe/Warsaw'
      )::time
    ) / 1800
  )::integer AS time_bucket,
  COALESCE(
    PERCENTILE_CONT(0.5) WITHIN GROUP (
      ORDER BY COALESCE(departure_delay_sec, arrival_delay_sec)
    ) FILTER (WHERE COALESCE(departure_delay_sec, arrival_delay_sec) IS NOT NULL),
    0
  )::double precision AS p50_delay_sec,
  COALESCE(
    PERCENTILE_CONT(0.85) WITHIN GROUP (
      ORDER BY COALESCE(departure_delay_sec, arrival_delay_sec)
    ) FILTER (WHERE COALESCE(departure_delay_sec, arrival_delay_sec) IS NOT NULL),
    0
  )::double precision AS p85_delay_sec,
  (
    COUNT(*) FILTER (WHERE schedule_relationship IN ('CANCELED', 'SKIPPED'))::double precision
    / GREATEST(COUNT(*), 1)
  ) AS cancel_rate,
  COUNT(*)::integer AS sample_count
FROM gtfs_rt_trip_updates
WHERE route_id IS NOT NULL
  AND service_date >= CURRENT_DATE - make_interval(days => $1)
GROUP BY provider, route_id, stop_id, day_type, time_bucket
HAVING COUNT(*) >= $2
ORDER BY provider, route_id, stop_id, day_type, time_bucket;
`;

/** Public holidays of every year the lookback window touches, as ISO dates. */
function holidaysInLookback(lookbackDays: number, now: Date): string[] {
  const startYear = new Date(now.getTime() - lookbackDays * 86_400_000).getUTCFullYear();
  const holidays: string[] = [];
  for (let year = startYear; year <= now.getUTCFullYear(); year += 1) {
    holidays.push(...polishHolidays(year));
  }
  return holidays;
}

export async function queryObservedDelayBuckets(
  executor: QueryExecutor,
  options: ExportOptions = { lookbackDays: 28, minSamples: 10 },
): Promise<ObservedDelayBucket[]> {
  const result = await executor.query<AggregatedRow>(AGGREGATE_DELAYS_SQL, [
    options.lookbackDays,
    options.minSamples,
    holidaysInLookback(options.lookbackDays, new Date()),
  ]);

  return result.rows
    .filter((row) => row.sample_count >= options.minSamples)
    .map((row) => ({
      provider: row.provider,
      routeId: row.route_id,
      stopId: row.stop_id,
      dayType: row.day_type,
      timeBucket: Number(row.time_bucket),
      p50DelaySec: Math.round(Number(row.p50_delay_sec)),
      p85DelaySec: Math.round(Number(row.p85_delay_sec)),
      cancelRate: Number(row.cancel_rate),
      sampleCount: Number(row.sample_count),
    }));
}

export async function exportObservedDelaysFile(
  executor: QueryExecutor,
  outputPath: string,
  options: ExportOptions = { lookbackDays: 28, minSamples: 10 },
): Promise<{ bucketCount: number; byteLength: number }> {
  const buckets = await queryObservedDelayBuckets(executor, options);
  const bytes = serializeObservedDelays(buckets);
  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, bytes);
  return { bucketCount: buckets.length, byteLength: bytes.length };
}
