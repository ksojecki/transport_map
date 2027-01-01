import type { QueryExecutor } from '../../storage/db.ts';

const PRUNE_TRAFFIC_SQL = `
DELETE FROM tristar_traffic_intensities
WHERE ctid IN (
  SELECT ctid
  FROM tristar_traffic_intensities
  WHERE observed_at < NOW() - make_interval(days => $1)
  LIMIT $2
);
`;

const PRUNE_MESSAGES_SQL = `
DELETE FROM tristar_road_messages
WHERE ctid IN (
  SELECT ctid
  FROM tristar_road_messages
  WHERE observed_at < NOW() - make_interval(days => $1)
  LIMIT $2
);
`;

const PRUNE_SPEEDS_SQL = `
DELETE FROM tristar_traffic_speeds
WHERE ctid IN (
  SELECT ctid
  FROM tristar_traffic_speeds
  WHERE observed_at < NOW() - make_interval(days => $1)
  LIMIT $2
);
`;

const PRUNE_WEATHER_SQL = `
DELETE FROM tristar_weather_readings
WHERE ctid IN (
  SELECT ctid
  FROM tristar_weather_readings
  WHERE observed_at < NOW() - make_interval(days => $1)
  LIMIT $2
);
`;

async function deleteInBatches(
  executor: QueryExecutor,
  sql: string,
  retentionDays: number,
  batchSize: number,
  maxBatches = 50,
): Promise<number> {
  const runBatch = async (iteration: number, deletedTotal: number): Promise<number> => {
    if (iteration >= maxBatches) {
      return deletedTotal;
    }
    const result = await executor.query(sql, [retentionDays, batchSize]);
    const deleted = result.rowCount ?? 0;
    if (deleted < batchSize) {
      return deletedTotal + deleted;
    }
    return runBatch(iteration + 1, deletedTotal + deleted);
  };
  return runBatch(0, 0);
}

export interface TristarRetentionResult {
  readonly trafficDeleted: number;
  readonly messagesDeleted: number;
  readonly weatherDeleted: number;
  readonly speedsDeleted: number;
}

export async function pruneTristarMeasurements(
  executor: QueryExecutor,
  retentionDays: number,
  batchSize = 5_000,
): Promise<TristarRetentionResult> {
  const trafficDeleted = await deleteInBatches(
    executor,
    PRUNE_TRAFFIC_SQL,
    retentionDays,
    batchSize,
  );
  const messagesDeleted = await deleteInBatches(
    executor,
    PRUNE_MESSAGES_SQL,
    retentionDays,
    batchSize,
  );
  const speedsDeleted = await deleteInBatches(executor, PRUNE_SPEEDS_SQL, retentionDays, batchSize);
  const weatherDeleted = await deleteInBatches(
    executor,
    PRUNE_WEATHER_SQL,
    retentionDays,
    batchSize,
  );
  return { trafficDeleted, messagesDeleted, weatherDeleted, speedsDeleted };
}
