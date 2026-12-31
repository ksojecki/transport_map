import { describe, expect, it } from 'vitest';
import {
  AccessBenchmarkQuerySchema,
  AccessBenchmarkResponseSchema,
  dayTypeOf,
  pickAccessBenchmark,
  type AccessBenchmarks,
  type DayBenchmark,
} from './accessBenchmarks.ts';

const district = (name: string, areaKm2: number) => ({
  name,
  city: 'Gdańsk',
  areaKm2,
  districtsReached: 2,
  bestTime: '08:00',
});

const day = (areaKm2: number): DayBenchmark => ({
  districts: [district('Wrzeszcz', areaKm2), district('Oliwa', areaKm2 / 2)],
  best: district('Wrzeszcz', areaKm2),
  average: { areaKm2, districtsReached: 2 },
});

const benchmarks: AccessBenchmarks = {
  storeSha256: 'abc',
  minimumTransfer: 2,
  dates: { workday: '2026-11-04', sunday: '2026-11-08' },
  variants: [
    { journeyLimit: 30, walkMinutes: 10, includeTransfers: true, workday: day(4), sunday: day(3) },
    { journeyLimit: 60, walkMinutes: 10, includeTransfers: false, workday: day(9), sunday: day(8) },
  ],
};

describe('dayTypeOf', () => {
  it('classifies Monday to Friday as workday and Sunday as sunday', () => {
    expect(dayTypeOf('2026-11-02')).toBe('workday');
    expect(dayTypeOf('2026-11-06')).toBe('workday');
    expect(dayTypeOf('2026-11-08')).toBe('sunday');
  });

  it('counts public holidays as sunday', () => {
    expect(dayTypeOf('2027-01-06')).toBe('sunday');
    expect(dayTypeOf('2026-08-15')).toBe('sunday');
  });

  it('returns null for Saturday and invalid dates', () => {
    expect(dayTypeOf('2026-11-07')).toBeNull();
    expect(dayTypeOf('not-a-date')).toBeNull();
  });
});

describe('pickAccessBenchmark', () => {
  it('returns the slim view of the exact variant', () => {
    const picked = pickAccessBenchmark(benchmarks, {
      journeyLimit: 60,
      walkMinutes: 10,
      includeTransfers: false,
    });
    expect(picked).toEqual({
      minimumTransfer: 2,
      dates: { workday: '2026-11-04', sunday: '2026-11-08' },
      journeyLimit: 60,
      walkMinutes: 10,
      includeTransfers: false,
      workday: {
        best: district('Wrzeszcz', 9),
        average: { areaKm2: 9, districtsReached: 2 },
        districtCount: 2,
      },
      sunday: {
        best: district('Wrzeszcz', 8),
        average: { areaKm2: 8, districtsReached: 2 },
        districtCount: 2,
      },
    });
    expect(AccessBenchmarkResponseSchema.parse(picked)).toEqual(picked);
  });

  it('returns undefined when no variant matches all three fields', () => {
    expect(
      pickAccessBenchmark(benchmarks, {
        journeyLimit: 60,
        walkMinutes: 10,
        includeTransfers: true,
      }),
    ).toBeUndefined();
    expect(
      pickAccessBenchmark(benchmarks, {
        journeyLimit: 45,
        walkMinutes: 10,
        includeTransfers: true,
      }),
    ).toBeUndefined();
  });
});

describe('AccessBenchmarkQuerySchema', () => {
  it('coerces numeric strings and maps includeTransfers to a boolean', () => {
    expect(
      AccessBenchmarkQuerySchema.parse({
        journeyLimit: '30',
        walkMinutes: '5',
        includeTransfers: 'false',
      }),
    ).toEqual({ journeyLimit: 30, walkMinutes: 5, includeTransfers: false });
  });

  it('rejects a missing or non-boolean includeTransfers and non-numeric limits', () => {
    expect(
      AccessBenchmarkQuerySchema.safeParse({ journeyLimit: '30', walkMinutes: '5' }).success,
    ).toBe(false);
    expect(
      AccessBenchmarkQuerySchema.safeParse({
        journeyLimit: 'x',
        walkMinutes: '5',
        includeTransfers: 'true',
      }).success,
    ).toBe(false);
    expect(
      AccessBenchmarkQuerySchema.safeParse({
        journeyLimit: '30',
        walkMinutes: '5',
        includeTransfers: 'yes',
      }).success,
    ).toBe(false);
  });
});
