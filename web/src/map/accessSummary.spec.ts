import {
  accessFor,
  TRICITY_DISTRICTS,
  type AccessBenchmarkResponse,
} from '@ksojecki/transport-heat-map-shared';
import type { PlaceReach } from '@ksojecki/transport-heat-map-shared/places';
import { describe, expect, it } from 'vitest';
import type { ReadyCoverage } from './components/ResultSummary';
import { compareWithTricity } from './accessSummary';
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

const town = (name: string): PlaceReach => ({ name, kind: 'town', areaKm2: 1, share: 0.01 });
const gdansk = town('Gdańsk');

describe('compareWithTricity', () => {
  it('measures the origin walk and reached districts for an ok search', () => {
    const expected = accessFor(coverageResponse(), TRICITY_DISTRICTS);
    const comparison = compareWithTricity(ready(), workday, benchmark, gdansk);

    expect(comparison).toMatchObject({
      areaKm2: Math.round(expected.areaKm2 * 10) / 10,
      districtsReached: expected.districtsReached,
      districtCount: TRICITY_DISTRICTS.length,
    });
    expect(comparison?.areaKm2).toBeGreaterThan(0);
  });

  it('reads zero when there are no origin stops, ignoring the origin circle', () => {
    const comparison = compareWithTricity(
      ready(coverageResponse({ status: 'no_origin_stops' })),
      workday,
      benchmark,
      gdansk,
    );

    expect(comparison).toMatchObject({ areaKm2: 0, districtsReached: 0, areaVsAverage: 0 });
  });

  it('compares only for a start in Gdańsk, Gdynia or Sopot', () => {
    for (const name of ['Gdańsk', 'Gdynia', 'Sopot']) {
      expect(compareWithTricity(ready(), workday, benchmark, town(name))).not.toBeNull();
    }

    expect(compareWithTricity(ready(), workday, benchmark, town('Słupsk'))).toBeNull();
    expect(compareWithTricity(ready(), workday, benchmark, null)).toBeNull();
    expect(
      compareWithTricity(ready(), workday, benchmark, { ...gdansk, kind: 'gmina' }),
    ).toBeNull();
  });

  it('has no comparison on Saturday, which is not benchmarked', () => {
    expect(compareWithTricity(ready(), saturday, benchmark, gdansk)).toBeNull();
  });

  it('has no comparison without rail, which the benchmark assumes', () => {
    const noRail = { ...workday, includeRail: false };

    expect(compareWithTricity(ready(), noRail, benchmark, gdansk)).toBeNull();
  });

  it('compares with the workday block on a workday and the sunday block on a Sunday', () => {
    expect(compareWithTricity(ready(), workday, benchmark, gdansk)).toMatchObject({
      dayType: 'workday',
      best: benchmark.workday.best,
      average: benchmark.workday.average,
      benchmarkDate: '2030-01-02',
    });
    expect(compareWithTricity(ready(), sunday, benchmark, gdansk)).toMatchObject({
      dayType: 'sunday',
      best: benchmark.sunday.best,
      average: benchmark.sunday.average,
      benchmarkDate: '2030-01-06',
    });
  });

  it('computes ratios against the benchmark and returns null for zero denominators', () => {
    const comparison = compareWithTricity(ready(), workday, benchmark, gdansk)!;

    expect(comparison.areaVsAverage).toBeCloseTo(comparison.areaKm2 / 2);
    expect(comparison.areaShareOfBest).toBeCloseTo(comparison.areaKm2 / 4);
    expect(comparison.districtsVsAverage).toBeCloseTo(comparison.districtsReached / 2);
    expect(comparison.districtsShareOfBest).toBeCloseTo(comparison.districtsReached / 6);

    const zeroAverage = {
      ...benchmark,
      workday: { ...benchmark.workday, average: { areaKm2: 0, districtsReached: 0 } },
    };

    expect(compareWithTricity(ready(), workday, zeroAverage, gdansk)).toMatchObject({
      areaVsAverage: null,
      districtsVsAverage: null,
    });
  });
});
