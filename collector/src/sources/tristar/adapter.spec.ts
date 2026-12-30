import { describe, expect, it } from 'vitest';
import type { QueryExecutor, QueryResult } from '../../storage/db.ts';
import type { FetchLike } from '../gtfs-rt/adapter.ts';
import { pollTristarMeasurements, syncTristarReference } from './adapter.ts';
import { pruneTristarMeasurements } from './retention.ts';

function createRecordingExecutor(): {
  executor: QueryExecutor;
  queries: Array<{ sql: string; params: readonly unknown[] }>;
} {
  const queries: Array<{ sql: string; params: readonly unknown[] }> = [];
  const executor: QueryExecutor = {
    async query<T extends Record<string, unknown>>(
      text: string,
      params: readonly unknown[] = [],
    ): Promise<QueryResult<T>> {
      queries.push({ sql: text, params });
      return { rows: [], rowCount: 1 };
    },
  };
  return { executor, queries };
}

const referenceFetch: FetchLike = async (url) => {
  if (url.endsWith('/road_segments')) {
    return Response.json([{ id: 'seg-1', name: 'Al. Grunwaldzka' }]);
  }
  if (url.endsWith('/weather_stations')) {
    return Response.json([{ id: 'st-1', name: 'Gdynia Port', lat: 54.53, lon: 18.55 }]);
  }
  return new Response('not found', { status: 404 });
};

const measurementFetch: FetchLike = async (url) => {
  if (url.endsWith('/traffic_intensities')) {
    return Response.json([{ segmentId: 'seg-1', speed: 42 }]);
  }
  if (url.endsWith('/messages')) {
    return Response.json([{ id: 'msg-1', text: 'Roadworks' }]);
  }
  if (url.endsWith('/weather_stations')) {
    return Response.json([{ id: 'st-1', temperature: 3.5 }]);
  }
  return new Response('not found', { status: 404 });
};

const failingFetch: FetchLike = async () => new Response('down', { status: 502 });

describe('TRISTAR road source adapter', () => {
  it('upserts road_segments and weather_stations reference metadata exclusively into tristar_* tables', async () => {
    const { executor, queries } = createRecordingExecutor();

    const result = await syncTristarReference(
      { baseUrl: 'https://tristar.test/ri/rest', timeoutMs: 5_000 },
      executor,
      referenceFetch,
      () => new Date('2026-12-30T10:00:00Z'),
    );

    expect(result).toMatchObject({ ok: true, segmentsCount: 1, stationsCount: 1 });
    expect(queries).toHaveLength(2);
    expect(queries[0]?.sql).toContain('INSERT INTO tristar_road_segments');
    expect(queries[1]?.sql).toContain('INSERT INTO tristar_weather_stations');
    for (const q of queries) {
      expect(q.sql).not.toContain('gtfs_rt');
    }
  });

  it('inserts traffic_intensities, messages, and weather snapshots into tristar_* tables', async () => {
    const { executor, queries } = createRecordingExecutor();

    const result = await pollTristarMeasurements(
      { baseUrl: 'https://tristar.test/ri/rest', timeoutMs: 5_000 },
      executor,
      measurementFetch,
      () => new Date('2026-12-30T10:05:00Z'),
    );

    expect(result).toMatchObject({ ok: true, trafficCount: 1, messagesCount: 1, weatherCount: 1 });
    expect(queries.map((q) => q.sql)).toEqual([
      expect.stringContaining('tristar_traffic_intensities'),
      expect.stringContaining('tristar_road_messages'),
      expect.stringContaining('tristar_weather_readings'),
    ]);
  });

  it('returns an isolated error result when TRISTAR is unreachable', async () => {
    const { executor } = createRecordingExecutor();

    const result = await pollTristarMeasurements(
      { baseUrl: 'https://tristar.test/ri/rest', timeoutMs: 5_000 },
      executor,
      failingFetch,
    );

    expect(result.ok).toBe(false);
    expect(result.errorMessage).toContain('HTTP 502');
  });

  it('prunes only TRISTAR measurement tables and never touches reference tables', async () => {
    const executedSql: string[] = [];
    const executor: QueryExecutor = {
      async query<T extends Record<string, unknown>>(text: string): Promise<QueryResult<T>> {
        executedSql.push(text);
        return { rows: [], rowCount: 3 };
      },
    };

    const result = await pruneTristarMeasurements(executor, 90, 100);
    expect(result).toEqual({ trafficDeleted: 3, messagesDeleted: 3, weatherDeleted: 3 });
    expect(executedSql.every((sql) => !sql.includes('tristar_road_segments'))).toBe(true);
    expect(executedSql.every((sql) => !sql.includes('tristar_weather_stations'))).toBe(true);
  });
});
