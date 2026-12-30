import GtfsRealtimeBindings from 'gtfs-realtime-bindings';
import { describe, expect, it } from 'vitest';
import type { QueryExecutor, QueryResult } from '../../storage/db.ts';
import { pollAllGtfsRtFeeds, pollGtfsRtFeed, type FetchLike } from './adapter.ts';
import type { GtfsRtFeedConfig } from './feeds.ts';
import { parseTripUpdatesFeed } from './parse.ts';
import { pruneGtfsRtTables } from './retention.ts';

const { transit_realtime: transitRealtime } = GtfsRealtimeBindings;

interface StoredRow {
  provider: string;
  serviceDate: string;
  tripId: string;
  stopId: string;
  stopSequence: number;
  routeId: string | null;
  arrivalDelaySec: number | null;
  departureDelaySec: number | null;
  scheduleRelationship: string;
  firstSeenAt: string;
  lastSeenAt: string;
  observationCount: number;
}

function encodeFeed(message: GtfsRealtimeBindings.transit_realtime.IFeedMessage): Uint8Array {
  return transitRealtime.FeedMessage.encode(message).finish();
}

function createInMemoryGtfsExecutor(): {
  executor: QueryExecutor;
  rows: Map<string, StoredRow>;
  pollRuns: unknown[][];
} {
  const rows = new Map<string, StoredRow>();
  const pollRuns: unknown[][] = [];

  const executor: QueryExecutor = {
    async query<T extends Record<string, unknown>>(
      text: string,
      params: readonly unknown[] = [],
    ): Promise<QueryResult<T>> {
      if (text.includes('INSERT INTO gtfs_rt_trip_updates')) {
        const providers = params[0] as string[];
        const dates = params[1] as string[];
        const trips = params[2] as string[];
        const stops = params[3] as string[];
        const seqs = params[4] as number[];
        const routes = params[5] as (string | null)[];
        const arrDelays = params[6] as (number | null)[];
        const depDelays = params[7] as (number | null)[];
        const rels = params[8] as string[];
        const ts = params[9] as string;

        for (let i = 0; i < providers.length; i += 1) {
          const key = `${providers[i]}|${dates[i]}|${trips[i]}|${stops[i]}|${seqs[i]}`;
          const existing = rows.get(key);
          if (existing) {
            rows.set(key, {
              ...existing,
              routeId: routes[i] ?? existing.routeId,
              arrivalDelaySec: arrDelays[i] ?? existing.arrivalDelaySec,
              departureDelaySec: depDelays[i] ?? existing.departureDelaySec,
              scheduleRelationship: rels[i] ?? existing.scheduleRelationship,
              lastSeenAt: ts,
              observationCount: existing.observationCount + 1,
            });
          } else {
            rows.set(key, {
              provider: providers[i] ?? '',
              serviceDate: dates[i] ?? '',
              tripId: trips[i] ?? '',
              stopId: stops[i] ?? '',
              stopSequence: seqs[i] ?? 0,
              routeId: routes[i] ?? null,
              arrivalDelaySec: arrDelays[i] ?? null,
              departureDelaySec: depDelays[i] ?? null,
              scheduleRelationship: rels[i] ?? 'SCHEDULED',
              firstSeenAt: ts,
              lastSeenAt: ts,
              observationCount: 1,
            });
          }
        }
        return { rows: [], rowCount: providers.length };
      }
      if (text.includes('INSERT INTO gtfs_rt_poll_runs')) {
        pollRuns.push([...params]);
        return { rows: [], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    },
  };

  return { executor, rows, pollRuns };
}

describe('GTFS-RT tripUpdates adapter', () => {
  it('parses valid stop updates, SKIPPED stops, and CANCELED trips', () => {
    const bytes = encodeFeed({
      header: { gtfsRealtimeVersion: '2.0', timestamp: 1_767_000_000 },
      entity: [
        {
          id: 'e1',
          tripUpdate: {
            trip: { tripId: 'trip-1', routeId: '101', startDate: '20261230' },
            stopTimeUpdate: [
              { stopId: 'S1', stopSequence: 1, arrival: { delay: 120 }, departure: { delay: 135 } },
              {
                stopId: 'S2',
                stopSequence: 2,
                scheduleRelationship:
                  transitRealtime.TripUpdate.StopTimeUpdate.ScheduleRelationship.SKIPPED,
              },
            ],
          },
        },
        {
          id: 'e2',
          tripUpdate: {
            trip: {
              tripId: 'trip-canceled',
              routeId: '202',
              startDate: '20261230',
              scheduleRelationship: transitRealtime.TripDescriptor.ScheduleRelationship.CANCELED,
            },
          },
        },
      ],
    });

    const parsed = parseTripUpdatesFeed('gdansk', bytes, new Date('2026-12-30T10:00:00Z'));
    expect(parsed.entityCount).toBe(2);
    expect(parsed.observations).toEqual([
      {
        provider: 'gdansk',
        serviceDate: '2026-12-30',
        tripId: 'trip-1',
        routeId: '101',
        stopId: 'S1',
        stopSequence: 1,
        arrivalDelaySec: 120,
        departureDelaySec: 135,
        scheduleRelationship: 'SCHEDULED',
      },
      {
        provider: 'gdansk',
        serviceDate: '2026-12-30',
        tripId: 'trip-1',
        routeId: '101',
        stopId: 'S2',
        stopSequence: 2,
        arrivalDelaySec: null,
        departureDelaySec: null,
        scheduleRelationship: 'SKIPPED',
      },
      {
        provider: 'gdansk',
        serviceDate: '2026-12-30',
        tripId: 'trip-canceled',
        routeId: '202',
        stopId: 'TRIP_CANCELED',
        stopSequence: 0,
        arrivalDelaySec: null,
        departureDelaySec: null,
        scheduleRelationship: 'CANCELED',
      },
    ]);
  });

  it('deduplicates repeated polls for the same trip stop and increments observation_count', async () => {
    const { executor, rows } = createInMemoryGtfsExecutor();
    const feed: GtfsRtFeedConfig = {
      provider: 'gdansk',
      url: 'https://example.test/gdansk',
      timeoutMs: 5_000,
    };

    const payload1 = encodeFeed({
      header: { gtfsRealtimeVersion: '2.0' },
      entity: [
        {
          id: '1',
          tripUpdate: {
            trip: { tripId: 't1', routeId: '6', startDate: '20261230' },
            stopTimeUpdate: [{ stopId: 'stop-A', stopSequence: 3, arrival: { delay: 60 } }],
          },
        },
      ],
    });
    const payload2 = encodeFeed({
      header: { gtfsRealtimeVersion: '2.0' },
      entity: [
        {
          id: '1',
          tripUpdate: {
            trip: { tripId: 't1', routeId: '6', startDate: '20261230' },
            stopTimeUpdate: [{ stopId: 'stop-A', stopSequence: 3, arrival: { delay: 95 } }],
          },
        },
      ],
    });

    await pollGtfsRtFeed(
      feed,
      executor,
      async () => new Response(Buffer.from(payload1), { status: 200 }),
      () => new Date('2026-12-30T10:00:00Z'),
    );
    await pollGtfsRtFeed(
      feed,
      executor,
      async () => new Response(Buffer.from(payload2), { status: 200 }),
      () => new Date('2026-12-30T10:01:00Z'),
    );

    expect(rows.size).toBe(1);
    const stored = rows.get('gdansk|2026-12-30|t1|stop-A|3');
    expect(stored).toMatchObject({
      arrivalDelaySec: 95,
      firstSeenAt: '2026-12-30T10:00:00.000Z',
      lastSeenAt: '2026-12-30T10:01:00.000Z',
      observationCount: 2,
    });
  });

  it('isolates single-feed failures so other feeds still succeed', async () => {
    const { executor, rows, pollRuns } = createInMemoryGtfsExecutor();
    const validBytes = encodeFeed({
      header: { gtfsRealtimeVersion: '2.0' },
      entity: [
        {
          id: 'g1',
          tripUpdate: {
            trip: { tripId: 'gdynia-trip', routeId: 'R', startDate: '20261230' },
            stopTimeUpdate: [{ stopId: 'G1', stopSequence: 1, departure: { delay: 30 } }],
          },
        },
      ],
    });

    const feeds: GtfsRtFeedConfig[] = [
      { provider: 'gdansk', url: 'https://example.test/fail', timeoutMs: 1_000 },
      { provider: 'gdynia', url: 'https://example.test/ok', timeoutMs: 1_000 },
    ];

    const fetchFn: FetchLike = async (url) => {
      if (url.includes('/fail')) {
        return new Response('upstream error', { status: 503 });
      }
      return new Response(Buffer.from(validBytes), { status: 200 });
    };

    const results = await pollAllGtfsRtFeeds(feeds, executor, fetchFn);
    expect(results).toHaveLength(2);
    expect(results[0]).toMatchObject({ provider: 'gdansk', ok: false, httpStatus: 503 });
    expect(results[1]).toMatchObject({
      provider: 'gdynia',
      ok: true,
      httpStatus: 200,
      observationCount: 1,
    });
    expect(rows.size).toBe(1);
    expect(pollRuns).toHaveLength(2);
  });

  it('prunes gtfs_rt tables in bounded batches', async () => {
    let calls = 0;
    const executor: QueryExecutor = {
      async query<T extends Record<string, unknown>>(): Promise<QueryResult<T>> {
        calls += 1;
        if (calls === 1) {
          return { rows: [], rowCount: 100 };
        }
        if (calls === 2) {
          return { rows: [], rowCount: 25 };
        }
        return { rows: [], rowCount: 10 };
      },
    };

    const result = await pruneGtfsRtTables(executor, 90, 100);
    expect(result).toEqual({ tripUpdatesDeleted: 125, pollRunsDeleted: 10 });
  });
});
