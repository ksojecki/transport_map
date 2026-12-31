import { describe, expect, it } from 'vitest';
import type { QueryExecutor, QueryResult } from './db.ts';
import { MIGRATIONS, runMigrations } from './migrations.ts';

function createMockMigrationExecutor(): {
  executor: QueryExecutor;
  applied: Set<string>;
  executedSql: string[];
} {
  const applied = new Set<string>();
  const executedSql: string[] = [];

  const executor: QueryExecutor = {
    async query<T extends Record<string, unknown>>(
      text: string,
      params?: readonly unknown[],
    ): Promise<QueryResult<T>> {
      executedSql.push(text);
      if (text.startsWith('SELECT id FROM schema_migrations')) {
        const rows = [...applied].map((id) => ({ id }) as unknown as T);
        return { rows, rowCount: rows.length };
      }
      if (text.startsWith('INSERT INTO schema_migrations')) {
        const id = params?.[0];
        if (typeof id === 'string') {
          applied.add(id);
        }
        return { rows: [], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    },
  };

  return { executor, applied, executedSql };
}

describe('runMigrations', () => {
  it('applies gtfs_rt and tristar migrations once and is idempotent on subsequent runs', async () => {
    const { executor, applied, executedSql } = createMockMigrationExecutor();

    const firstRun = await runMigrations(executor);
    expect(firstRun).toEqual([
      '001_gtfs_rt_tables',
      '002_tristar_tables',
      '003_gtfs_rt_trip_id_backfill',
      '004_drop_trip_updates_last_seen_index',
      '005_tristar_traffic_speeds',
    ]);
    expect([...applied]).toEqual([
      '001_gtfs_rt_tables',
      '002_tristar_tables',
      '003_gtfs_rt_trip_id_backfill',
      '004_drop_trip_updates_last_seen_index',
      '005_tristar_traffic_speeds',
    ]);

    const sqlCountAfterFirstRun = executedSql.length;
    const secondRun = await runMigrations(executor);
    expect(secondRun).toEqual([]);
    expect(executedSql.length).toBe(sqlCountAfterFirstRun + 2);
  });

  it('keeps TRISTAR tables completely independent from GTFS-RT tables', () => {
    const tristarMigration = MIGRATIONS.find((m) => m.id === '002_tristar_tables');
    expect(tristarMigration).toBeDefined();
    expect(tristarMigration?.sql).not.toContain('gtfs_rt');
    expect(tristarMigration?.sql).not.toContain('REFERENCES');
    expect(tristarMigration?.sql).toContain('tristar_road_segments');
    expect(tristarMigration?.sql).toContain('tristar_weather_stations');
    expect(tristarMigration?.sql).toContain('tristar_traffic_intensities');
    expect(tristarMigration?.sql).toContain('tristar_road_messages');
    expect(tristarMigration?.sql).toContain('tristar_weather_readings');
  });
});
