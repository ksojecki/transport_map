import {
  accessFor,
  deriveCoverageAtJourneyLimit,
  TRICITY_DISTRICTS,
  type CoverageResponse,
  type DayBenchmark,
  type District,
  type DistrictAccess,
} from '@ksojecki/transport-heat-map-shared';
import type { TimetableStore } from '../timetable-store/load.ts';
import { calculateCoverage } from './coverage.ts';
import { nearbyStops, WALKING_SPEED } from './stops.ts';

const DEPARTURES = ['00:00', '06:00', '08:00', '10:00', '13:00', '16:00', '18:00', '20:00'];
export const MINIMUM_TRANSFER = 2;

/** One (day, walk, transfers) combination; a worker computes its DayBenchmark[] from the store file. */
export type DayJob = {
  storePath: string;
  date: string;
  walkMinutes: number;
  includeTransfers: boolean;
  journeyLimits: number[];
};

const round1 = (value: number) => Math.round(value * 10) / 10;

/** Hand-placed centres can sit in a gap between stops; start from the nearest stop within 1.5 km then. */
function originOf(store: TimetableStore, district: District, walkMinutes: number) {
  const reach = walkMinutes * 60 * WALKING_SPEED;
  if (nearbyStops(store, district, reach).length > 0) {
    return district;
  }
  const nearest = nearbyStops(store, district, 1500).toSorted(
    (a, b) => a.walkSeconds - b.walkSeconds,
  )[0];
  return nearest?.stop ?? district;
}

function summarize(districts: DistrictAccess[]): DayBenchmark {
  const mean = (pick: (item: DistrictAccess) => number) =>
    round1(districts.reduce((sum, item) => sum + pick(item), 0) / districts.length);
  return {
    districts,
    best: districts.reduce((a, b) => (b.areaKm2 > a.areaKm2 ? b : a)),
    average: {
      areaKm2: mean((d) => d.areaKm2),
      districtsReached: mean((d) => d.districtsReached),
    },
  };
}

/** One DayBenchmark per journey limit; each district runs once per departure at the largest limit. */
export function dayBenchmarks(
  store: TimetableStore,
  date: string,
  walkMinutes: number,
  includeTransfers: boolean,
  journeyLimits: number[],
): DayBenchmark[] {
  const computedLimit = Math.max(...journeyLimits);
  const perLimit = journeyLimits.map(() => [] as DistrictAccess[]);
  for (const district of TRICITY_DISTRICTS) {
    const origin = originOf(store, district, walkMinutes);
    const runs = DEPARTURES.map((time) => ({
      time,
      // shortcut: calculateCoverage's inferred return type is wider than CoverageResponse, cast until it is annotated.
      response: calculateCoverage(store, {
        latitude: origin.latitude,
        longitude: origin.longitude,
        date,
        time,
        journeyLimit: computedLimit,
        walkMinutes,
        minimumTransfer: MINIMUM_TRANSFER,
        includeTransfers,
        includeRail: true,
      }) as CoverageResponse,
    }));
    journeyLimits.forEach((limit, index) => {
      const measured = runs.map(({ time, response }) => ({
        time,
        ...accessFor(
          deriveCoverageAtJourneyLimit(response, limit, walkMinutes),
          walkMinutes,
          TRICITY_DISTRICTS,
        ),
      }));
      // Best departure per district: largest area, then most districts reached.
      const best = measured.reduce((a, b) =>
        b.areaKm2 > a.areaKm2 ||
        (b.areaKm2 === a.areaKm2 && b.districtsReached > a.districtsReached)
          ? b
          : a,
      );
      perLimit[index].push({
        name: district.name,
        city: district.city,
        areaKm2: round1(best.areaKm2),
        districtsReached: best.districtsReached,
        bestTime: best.time,
      });
    });
  }
  return perLimit.map(summarize);
}
