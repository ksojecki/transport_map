import type { QueryResultRow } from 'pg';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { QueryExecutor, QueryResult } from '../storage/db.ts';
import { queryObservedDelayBuckets } from './aggregate.ts';

describe('queryObservedDelayBuckets day types', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2027-01-03T12:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('passes the public holidays of every year the lookback crosses', async () => {
    const parameters: unknown[][] = [];
    const executor: QueryExecutor = {
      async query<T extends QueryResultRow = QueryResultRow>(
        _text: string,
        params?: readonly unknown[],
      ): Promise<QueryResult<T>> {
        parameters.push([...(params ?? [])]);
        return { rows: [], rowCount: 0 };
      },
    };

    await queryObservedDelayBuckets(executor, { lookbackDays: 28, minSamples: 10 });

    const holidays = parameters[0][2] as string[];
    expect(holidays).toContain('2026-12-25');
    expect(holidays).toContain('2027-01-01');
    expect(holidays).toContain('2027-01-06');
  });
});
