import { describe, expect, it } from 'vitest';
import type { QueryExecutor, QueryResult } from '../../storage/db.ts';
import { pruneGtfsRtTables } from './retention.ts';

const BATCH_SIZE = 5_000;
const FULL_TRIP_UPDATE_BATCHES = 60;
const TRAILING_TRIP_UPDATES = 10;

function createMockRetentionExecutor(): { executor: QueryExecutor; executedSql: string[] } {
  const executedSql: string[] = [];
  let tripUpdateCalls = 0;

  const executor: QueryExecutor = {
    async query<T extends Record<string, unknown>>(text: string): Promise<QueryResult<T>> {
      executedSql.push(text);
      if (text.includes('FROM gtfs_rt_trip_updates')) {
        tripUpdateCalls += 1;
        const rowCount =
          tripUpdateCalls <= FULL_TRIP_UPDATE_BATCHES ? BATCH_SIZE : TRAILING_TRIP_UPDATES;
        return { rows: [], rowCount };
      }
      return { rows: [], rowCount: 3 };
    },
  };

  return { executor, executedSql };
}

describe('pruneGtfsRtTables', () => {
  it('deletes trip updates beyond the old 50-batch cap and filters them by service_date', async () => {
    const { executor, executedSql } = createMockRetentionExecutor();

    const result = await pruneGtfsRtTables(executor, 90, BATCH_SIZE);

    expect(result.tripUpdatesDeleted).toBe(
      FULL_TRIP_UPDATE_BATCHES * BATCH_SIZE + TRAILING_TRIP_UPDATES,
    );
    const tripUpdateSql = executedSql.filter((text) => text.includes('FROM gtfs_rt_trip_updates'));
    expect(tripUpdateSql.length).toBe(FULL_TRIP_UPDATE_BATCHES + 1);
    expect(tripUpdateSql[0]).toContain('service_date');
    expect(tripUpdateSql[0]).not.toContain('last_seen_at');
  });

  it('still prunes poll runs by polled_at', async () => {
    const { executor, executedSql } = createMockRetentionExecutor();

    const result = await pruneGtfsRtTables(executor, 90, BATCH_SIZE);

    expect(result.pollRunsDeleted).toBe(3);
    const pollRunSql = executedSql.find((text) => text.includes('FROM gtfs_rt_poll_runs'));
    expect(pollRunSql).toContain('polled_at');
  });
});
