import type { QueryExecutor } from '../../storage/db.ts';

const PRUNE_TRIP_UPDATES_SQL = `
DELETE FROM gtfs_rt_trip_updates
WHERE ctid IN (
  SELECT ctid
  FROM gtfs_rt_trip_updates
  WHERE last_seen_at < NOW() - make_interval(days => $1)
  LIMIT $2
);
`;

const PRUNE_POLL_RUNS_SQL = `
DELETE FROM gtfs_rt_poll_runs
WHERE ctid IN (
  SELECT ctid
  FROM gtfs_rt_poll_runs
  WHERE polled_at < NOW() - make_interval(days => $1)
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

export interface GtfsRtRetentionResult {
  readonly tripUpdatesDeleted: number;
  readonly pollRunsDeleted: number;
}

export async function pruneGtfsRtTables(
  executor: QueryExecutor,
  retentionDays: number,
  batchSize = 5_000,
): Promise<GtfsRtRetentionResult> {
  const tripUpdatesDeleted = await deleteInBatches(
    executor,
    PRUNE_TRIP_UPDATES_SQL,
    retentionDays,
    batchSize,
  );
  const pollRunsDeleted = await deleteInBatches(
    executor,
    PRUNE_POLL_RUNS_SQL,
    retentionDays,
    batchSize,
  );
  return { tripUpdatesDeleted, pollRunsDeleted };
}
