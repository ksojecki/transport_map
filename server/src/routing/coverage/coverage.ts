import type { Point } from '@ksojecki/transport-heat-map-shared';
import type { TimetableStore } from '../timetable-store/load.ts';
import { nearbyStops, WALKING_SPEED } from './stops.ts';
import { createSchedule, type Schedule } from './schedule.ts';
import { searchJourneys } from './search.ts';
import {
  buildIsochrones,
  homeWalkRadiusMeters,
  selectJourneys,
  toDestination,
  visibleDestinations,
  type Destination,
} from './result.ts';

export function getTravelAvailability(store: TimetableStore, includeRail = true) {
  return { ...store.availability(includeRail) };
}

function previousDate(value: string): string {
  const date = new Date(`${value}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

const dashed = (value: string | null) => value?.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3');

function providerCoverage(store: TimetableStore, date: string, includeRail: boolean) {
  return store
    .coverageBounds(includeRail)
    .map(({ provider, start, end }) => ({
      provider,
      start: dashed(start) ?? null,
      end: dashed(end) ?? null,
      status:
        start && end && date.replaceAll('-', '') >= start && date.replaceAll('-', '') <= end
          ? 'covered'
          : 'outside_coverage',
    }))
    .filter((item) => item.start && item.end);
}

/** Per-request view of the day: bit0 = service runs today, bit1 = it runs on the previous day. */
function serviceFlagsFor(
  store: TimetableStore,
  date: string,
  covered: boolean,
  includeRail: boolean,
) {
  const serviceFlags = new Uint8Array(store.serviceCount);
  let hasActive = false;
  if (covered) {
    for (const [day, bit] of [
      [date, 1],
      [previousDate(date), 2],
    ] as const) {
      for (const service of store.activeServiceIndices(Number(day.replaceAll('-', '')))) {
        serviceFlags[service] |= bit;
      }
    }
    for (let s = 0; s < serviceFlags.length; s++) {
      hasActive ||= serviceFlags[s] !== 0 && store.serviceHasRows(s, includeRail);
    }
  }
  return { serviceFlags, hasActive };
}

function coverageSummary(coverage: Array<{ start: string | null; end: string | null }>) {
  return {
    start:
      coverage
        .map((item) => item.start)
        .filter(Boolean)
        .toSorted()[0] ?? null,
    end:
      coverage
        .map((item) => item.end)
        .filter(Boolean)
        .toSorted()
        .at(-1) ?? null,
  };
}

function coverageStatus(covered: boolean, hasActive: boolean, originCount: number) {
  if (!covered) {
    return 'outside_coverage';
  }
  if (!hasActive) {
    return 'no_active_service';
  }
  return originCount === 0 ? 'no_origin_stops' : 'ok';
}

type CoverageInput = {
  latitude: number;
  longitude: number;
  date: string;
  time: string;
  journeyLimit: number;
  walkMinutes: number;
  minimumTransfer: number;
  includeTransfers: boolean;
  includeRail?: boolean;
};

/** Reachable origins and the visible destinations for one request. */
function journeysFor(
  store: TimetableStore,
  input: CoverageInput,
  window: { startSeconds: number; deadline: number },
  schedule: Schedule,
  origin: Point,
) {
  const maxWalk = input.walkMinutes * 60;
  const origins = nearbyStops(store, origin, maxWalk * WALKING_SPEED).filter(
    ({ stop, walkSeconds }) =>
      walkSeconds <= input.journeyLimit * 60 &&
      schedule.isActiveStop(store.stopIndex(stop.provider, stop.id)),
  );
  const { direct, transfers } = searchJourneys(
    store,
    schedule,
    {
      includeTransfers: input.includeTransfers,
      minimumTransfer: input.minimumTransfer,
      ...window,
    },
    origins,
  );
  const journeys = selectJourneys(direct, transfers, input.includeTransfers);
  const timing = { startSeconds: window.startSeconds, journeyLimit: input.journeyLimit, maxWalk };
  const selected = [...journeys]
    .map(([key, journey]) => toDestination(store, key, journey, timing))
    .toSorted((a, b) => a.journey.arrival - b.journey.arrival);
  const visible: Destination[] = visibleDestinations(store, selected, journeys);
  return { origins, selected, visible };
}

export function calculateCoverage(store: TimetableStore, input: CoverageInput) {
  const includeRail = input.includeRail ?? true;
  const coverage = providerCoverage(store, input.date, includeRail);
  const covered = coverage.some((item) => item.status === 'covered');
  const startSeconds = Number(input.time.slice(0, 2)) * 3600 + Number(input.time.slice(3, 5)) * 60;
  const deadline = startSeconds + input.journeyLimit * 60;
  const { serviceFlags, hasActive } = serviceFlagsFor(store, input.date, covered, includeRail);
  const schedule = createSchedule(store, { serviceFlags, includeRail, startSeconds, deadline });
  const origin: Point = { latitude: input.latitude, longitude: input.longitude };
  const maxWalk = input.walkMinutes * 60;
  const { origins, selected, visible } = journeysFor(
    store,
    input,
    { startSeconds, deadline },
    schedule,
    origin,
  );
  const { contourSources, contours } = buildIsochrones(
    origin,
    maxWalk,
    input.journeyLimit,
    selected,
  );

  return {
    status: coverageStatus(covered, hasActive, origins.length),
    date: input.date,
    time: input.time,
    coverage: { ...coverageSummary(coverage), providers: coverage },
    counts: {
      direct: visible.filter((item) => item.journey.kind === 'direct').length,
      transfers: visible.filter((item) => item.journey.kind === 'transfer').length,
      origins: origins.length,
    },
    originWalk: {
      center: origin,
      radiusMeters: homeWalkRadiusMeters(maxWalk, input.journeyLimit),
    },
    originStops: origins.map(({ stop, walkSeconds }) => ({ ...stop, walkSeconds })),
    destinations: visible,
    contourSources,
    contours,
  };
}
