import { describe, expect, it } from 'vitest';
import type { QueryExecutor, QueryResult } from '../../storage/db.ts';
import type { FetchLike } from '../gtfs-rt/adapter.ts';
import { pollTristarMeasurements, syncTristarReference } from './adapter.ts';
import { pruneTristarMeasurements } from './retention.ts';

interface RecordingOptions {
  readonly segmentRows?: Array<{ segment_id: string; payload: unknown }>;
  readonly insertRowCount?: number;
}

function createRecordingExecutor(options: RecordingOptions = {}): {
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
      if (text.startsWith('SELECT segment_id, payload FROM tristar_road_segments')) {
        const rows = (options.segmentRows ?? []) as unknown as T[];
        return { rows, rowCount: rows.length };
      }
      return { rows: [], rowCount: options.insertRowCount ?? 1 };
    },
  };
  return { executor, queries };
}

const GDANSK_SEGMENT_ROWS = [
  {
    segment_id: '6617',
    payload: {
      id: 6617,
      geometry: {
        type: 'LineString',
        coordinates: [
          [18.6243112, 54.3725575],
          [18.6244, 54.3726],
        ],
      },
    },
  },
  {
    segment_id: '7001',
    payload: {
      id: 7001,
      geometry: {
        type: 'LineString',
        coordinates: [
          [18.53, 54.52],
          [18.5301, 54.5201],
        ],
      },
    },
  },
  { segment_id: '9999', payload: { id: 9999, geometry: null } },
];

const TRISTAR_CONFIG = { baseUrl: 'https://tristar.test/ri/rest', timeoutMs: 5_000 };

const referenceFetch: FetchLike = async (url) => {
  if (url.endsWith('/road_segments')) {
    return Response.json({
      road_segments: [
        {
          id: 6617,
          geometry: {
            type: 'LineString',
            coordinates: [
              [18.6243112, 54.3725575],
              [18.6244, 54.3726],
            ],
          },
          lastUpdate: '2018-09-02 01:20:33',
        },
      ],
    });
  }
  if (url.endsWith('/weather_stations')) {
    return Response.json({
      weatherStations: [
        {
          id: 5,
          code: 'DSM241',
          street: 'Wielkopolska - Sopocka - Nowodworcowa',
          location: { type: 'Point', coordinates: [18.5080212611111, 54.4689278888889] },
          lastUpdate: '2018-09-28 01:35:05',
        },
      ],
    });
  }
  return new Response('not found', { status: 404 });
};

const measurementFetch: FetchLike = async (url) => {
  if (url.endsWith('/traffic_intensities')) {
    return Response.json([
      {
        eventId: 287119246,
        roadSegmentId: 32672,
        intensity: 12.0,
        measureTime: '2026-12-29 02:02:11',
      },
    ]);
  }
  if (url.endsWith('/traffic_speeds')) {
    return Response.json([
      {
        eventId: 775311539,
        roadSegmentId: 6617,
        speed: 49.99999999968,
        measureTime: '2026-12-31 22:55:50',
      },
      { eventId: 775311540, roadSegmentId: 7001, speed: 30.04, measureTime: '2026-12-31 22:55:50' },
      { eventId: 775311541, roadSegmentId: 9999, speed: 20, measureTime: '2026-12-31 22:55:50' },
    ]);
  }
  if (url.endsWith('/messages')) {
    return new Response('', { status: 200 });
  }
  if (url.endsWith('/weather_stations_data')) {
    return Response.json([
      {
        id: 7809690,
        weatherStationId: 5,
        airTemperature: 5.98,
        windSpeed: 1.0,
        measureTime: '2026-12-31 00:33:20',
      },
    ]);
  }
  return new Response('not found', { status: 404 });
};

const emptyTrafficFetch: FetchLike = async (url) => {
  if (url.endsWith('/traffic_intensities')) {
    return new Response('', { status: 200 });
  }
  return measurementFetch(url);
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
    expect(queries[0]?.params[0]).toBe('6617');
    expect(queries[1]?.sql).toContain('INSERT INTO tristar_weather_stations');
    expect(queries[1]?.params.slice(0, 4)).toEqual([
      '5',
      'Wielkopolska - Sopocka - Nowodworcowa',
      54.4689278888889,
      18.5080212611111,
    ]);
    for (const q of queries) {
      expect(q.sql).not.toContain('gtfs_rt');
    }
  });

  it('inserts traffic_intensities, messages, and weather snapshots into tristar_* tables', async () => {
    const { executor, queries } = createRecordingExecutor();

    const result = await pollTristarMeasurements(
      TRISTAR_CONFIG,
      executor,
      measurementFetch,
      () => new Date('2026-12-30T10:05:00Z'),
    );

    expect(result).toMatchObject({
      ok: true,
      trafficCount: 1,
      messagesCount: 0,
      weatherCount: 1,
      speedsCount: 0,
    });
    expect(queries.map((q) => q.sql)).toEqual([
      expect.stringContaining('tristar_traffic_intensities'),
      expect.stringContaining('tristar_weather_readings'),
      expect.stringContaining('SELECT segment_id, payload FROM tristar_road_segments'),
    ]);
    expect(queries[0]?.params[1]).toBe('32672');
    expect(queries[1]?.params[1]).toBe('5');
  });

  it('stores only Gdańsk speeds, rounded to one decimal, and skips null geometry', async () => {
    const { executor, queries } = createRecordingExecutor({ segmentRows: GDANSK_SEGMENT_ROWS });

    const result = await pollTristarMeasurements(
      TRISTAR_CONFIG,
      executor,
      measurementFetch,
      () => new Date('2026-12-30T10:05:00Z'),
    );

    expect(result).toMatchObject({ ok: true, speedsCount: 1 });
    const speedQueries = queries.filter((q) => q.sql.includes('tristar_traffic_speeds'));
    expect(speedQueries).toHaveLength(1);
    expect(speedQueries[0]?.params).toEqual(['2026-12-30T10:05:00.000Z', '6617', 50]);
  });

  it('reports zero speeds when every Gdańsk speed is unchanged', async () => {
    const { executor } = createRecordingExecutor({
      segmentRows: GDANSK_SEGMENT_ROWS,
      insertRowCount: 0,
    });

    const result = await pollTristarMeasurements(
      TRISTAR_CONFIG,
      executor,
      measurementFetch,
      () => new Date('2026-12-30T10:05:00Z'),
    );

    expect(result).toMatchObject({ ok: true, speedsCount: 0 });
  });

  it('treats an empty messages body as an empty list', async () => {
    const { executor } = createRecordingExecutor();

    const result = await pollTristarMeasurements(
      TRISTAR_CONFIG,
      executor,
      measurementFetch,
      () => new Date('2026-12-30T10:05:00Z'),
    );

    expect(result).toMatchObject({ ok: true, messagesCount: 0, errorMessage: null });
  });

  it('fails the poll when a non-messages endpoint answers with an empty body', async () => {
    const { executor, queries } = createRecordingExecutor();

    const result = await pollTristarMeasurements(TRISTAR_CONFIG, executor, emptyTrafficFetch);

    expect(result.ok).toBe(false);
    expect(result.errorMessage).toContain('traffic_intensities');
    expect(queries).toHaveLength(0);
  });

  it('returns an isolated error result when TRISTAR is unreachable', async () => {
    const { executor } = createRecordingExecutor();

    const result = await pollTristarMeasurements(TRISTAR_CONFIG, executor, failingFetch);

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
    expect(result).toEqual({
      trafficDeleted: 3,
      messagesDeleted: 3,
      weatherDeleted: 3,
      speedsDeleted: 3,
    });
    expect(executedSql.every((sql) => !sql.includes('tristar_road_segments'))).toBe(true);
    expect(executedSql.every((sql) => !sql.includes('tristar_weather_stations'))).toBe(true);
  });
});
