import { describe, expect, it } from 'vitest';
import type { QueryExecutor, QueryResult } from '../storage/db.ts';
import { queryObservedDelayBuckets } from './aggregate.ts';
import {
  deserializeObservedDelays,
  serializeObservedDelays,
  type ObservedDelayBucket,
} from './format.ts';

describe('observed-delays.bin binary format and exporter', () => {
  it('round-trips buckets with HMOD header and SHA-256 checksum', () => {
    const buckets: ObservedDelayBucket[] = [
      {
        provider: 'gdansk',
        routeId: '6',
        stopId: 'stop-100',
        dayType: 'workday',
        timeBucket: 16,
        p50DelaySec: 45,
        p85DelaySec: 180,
        cancelRate: 0.025,
        sampleCount: 42,
      },
      {
        provider: 'gdynia',
        routeId: 'R',
        stopId: 'stop-200',
        dayType: 'sunday',
        timeBucket: 24,
        p50DelaySec: -15,
        p85DelaySec: 60,
        cancelRate: 0,
        sampleCount: 15,
      },
    ];

    const encoded = serializeObservedDelays(buckets);
    expect(encoded.toString('ascii', 0, 4)).toBe('HMOD');

    const decoded = deserializeObservedDelays(encoded);
    expect(decoded).toEqual(buckets);
  });

  it('rejects tampered bytes via SHA-256 verification', () => {
    const encoded = serializeObservedDelays([
      {
        provider: 'gdansk',
        routeId: '101',
        stopId: 'S1',
        dayType: 'saturday',
        timeBucket: 20,
        p50DelaySec: 30,
        p85DelaySec: 90,
        cancelRate: 0.01,
        sampleCount: 20,
      },
    ]);
    const tampered = Buffer.from(encoded);
    tampered[tampered.length - 1] = (tampered[tampered.length - 1] ?? 0) ^ 0xff;

    expect(() => deserializeObservedDelays(tampered)).toThrow(/checksum mismatch/);
  });

  it('omits sparse buckets below the minimum sample threshold', async () => {
    const executor: QueryExecutor = {
      async query<T extends Record<string, unknown>>(): Promise<QueryResult<T>> {
        const rows = [
          {
            provider: 'gdansk',
            route_id: '6',
            stop_id: 'S1',
            day_type: 'workday',
            time_bucket: 16,
            p50_delay_sec: 40,
            p85_delay_sec: 120,
            cancel_rate: 0.05,
            sample_count: 12,
          },
          {
            provider: 'gdansk',
            route_id: '6',
            stop_id: 'S2',
            day_type: 'workday',
            time_bucket: 16,
            p50_delay_sec: 15,
            p85_delay_sec: 30,
            cancel_rate: 0,
            sample_count: 4,
          },
        ] as unknown as T[];
        return { rows, rowCount: rows.length };
      },
    };

    const buckets = await queryObservedDelayBuckets(executor, { lookbackDays: 28, minSamples: 10 });
    expect(buckets).toHaveLength(1);
    expect(buckets[0]?.stopId).toBe('S1');
  });
});
