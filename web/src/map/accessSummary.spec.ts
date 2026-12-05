import {
  accessFor,
  TRICITY_DISTRICTS,
  type AccessBenchmarkResponse,
} from '@ksojecki/transport-heat-map-shared';
import { describe, expect, it } from 'vitest';
import type { ReadyCoverage } from './components/ResultSummary';
import { summarizeAccess } from './accessSummary';
import { defaultTravelOptions, type TravelOptions } from './hooks/useTravelOptions';
import { coverageResponse, home } from './map-page-fixtures.test-utils';

// 2030-01-02 is a Wednesday, 2030-01-05 a Saturday, 2030-01-06 a Sunday.
const workday: TravelOptions = { ...defaultTravelOptions(), date: '2030-01-02', walkMinutes: 5 };
const sunday = { ...workday, date: '2030-01-06' };
const saturday = { ...workday, date: '2030-01-05' };

const ready = (data = coverageResponse()): ReadyCoverage => ({
  phase: 'ready',
  data,
  includeTransfers: true,
  origin: home,
});

const day = (areaKm2: number, districtsReached: number) => ({
  best: {
    name: 'Wrzeszcz',
    city: 'Gdańsk',
    areaKm2,
    districtsReached,
    bestTime: '08:00',
  },
  average: { areaKm2: areaKm2 / 2, districtsReached: 2 },
  districtCount: 40,
});

const benchmark: AccessBenchmarkResponse = {
  minimumTransfer: 2,
  dates: { workday: '2030-01-02', sunday: '2030-01-06' },
  journeyLimit: 30,
  walkMinutes: 5,
  includeTransfers: true,
  workday: day(4, 6),
  sunday: day(8, 4),
};

describe('summarizeAccess', () => {
  it('measures the origin walk and reached districts for an ok search', () => {
    const expected = accessFor(coverageResponse(), 5, TRICITY_DISTRICTS);
    const summary = summarizeAccess(ready(), workday, null);

    expect(summary).toEqual({
      areaKm2: Math.round(expected.areaKm2 * 10) / 10,
      districtsReached: expected.districtsReached,
      districtCount: TRICITY_DISTRICTS.length,
      comparison: null,
    });
    expect(summary.areaKm2).toBeGreaterThan(0);
  });

  it('reads zero when there are no origin stops, ignoring the origin circle', () => {
    const summary = summarizeAccess(
      ready(coverageResponse({ status: 'no_origin_stops' })),
      workday,
      benchmark,
    );

    expect(summary).toMatchObject({ areaKm2: 0, districtsReached: 0 });
    expect(summary.comparison?.areaVsAverage).toBe(0);
  });

  it('has no comparison on Saturday, which is not benchmarked', () => {
    expect(summarizeAccess(ready(), saturday, benchmark).comparison).toBeNull();
  });

  it('has no comparison without rail, which the benchmark assumes', () => {
    expect(
      summarizeAccess(ready(), { ...workday, includeRail: false }, benchmark).comparison,
    ).toBeNull();
  });

  it('compares with the workday block on a workday and the sunday block on a Sunday', () => {
    const onWorkday = summarizeAccess(ready(), workday, benchmark).comparison;
    const onSunday = summarizeAccess(ready(), sunday, benchmark).comparison;

    expect(onWorkday).toMatchObject({
      dayType: 'workday',
      best: benchmark.workday.best,
      average: benchmark.workday.average,
      benchmarkDate: '2030-01-02',
    });
    expect(onSunday).toMatchObject({
      dayType: 'sunday',
      best: benchmark.sunday.best,
      average: benchmark.sunday.average,
      benchmarkDate: '2030-01-06',
    });
  });

  it('computes ratios against the benchmark and returns null for zero denominators', () => {
    const own = summarizeAccess(ready(), workday, benchmark);
    const comparison = own.comparison!;

    expect(comparison.areaVsAverage).toBeCloseTo(own.areaKm2 / 2);
    expect(comparison.areaShareOfBest).toBeCloseTo(own.areaKm2 / 4);
    expect(comparison.districtsVsAverage).toBeCloseTo(own.districtsReached / 2);
    expect(comparison.districtsShareOfBest).toBeCloseTo(own.districtsReached / 6);

    const zeroAverage = {
      ...benchmark,
      workday: { ...benchmark.workday, average: { areaKm2: 0, districtsReached: 0 } },
    };
    expect(summarizeAccess(ready(), workday, zeroAverage).comparison).toMatchObject({
      areaVsAverage: null,
      districtsVsAverage: null,
    });
  });
});
