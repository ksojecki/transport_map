import {
  buildContours,
  type CoverageResponse,
  type Point,
} from '@ksojecki/transport-heat-map-shared';
import type { TimetableStore } from '../timetable-store/load.ts';
import { distance, stopAtRow, stopObject, WALKING_SPEED, type Stop } from './stops.ts';
import { arrivalAt } from './schedule.ts';
import { routePath } from './path.ts';
import type { Journey } from './types.ts';

export type Destination = {
  stop: Stop;
  journey: {
    kind: 'direct' | 'transfer';
    departure: number;
    arrival: number;
    durationSeconds: number;
    walkSeconds: number;
    waitSeconds: number;
    transferWaitSeconds: number;
  };
  circle: { radiusMeters: number };
  path: CoverageResponse['destinations'][number]['path'];
  transferStops: Stop[];
};

export type Timing = { startSeconds: number; journeyLimit: number; maxWalk: number };

/** The fastest journey per arrival stop, preferring a direct ride on ties. */
export function selectJourneys(
  direct: Map<number, Journey>,
  transfers: Map<number, Journey>,
  includeTransfers: boolean,
): Map<number, Journey> {
  const selected = new Map<number, Journey>();
  for (const key of new Set([...direct.keys(), ...(includeTransfers ? transfers.keys() : [])])) {
    const directJourney = direct.get(key),
      transferJourney = includeTransfers ? transfers.get(key) : undefined;
    selected.set(
      key,
      !transferJourney || (directJourney && directJourney.arrival <= transferJourney.arrival)
        ? directJourney!
        : transferJourney,
    );
  }
  return selected;
}

export function toDestination(
  store: TimetableStore,
  key: number,
  journey: Journey,
  timing: Timing,
): Destination {
  const { startSeconds, journeyLimit, maxWalk } = timing;
  const durationSeconds = journey.arrival - startSeconds,
    remaining = Math.max(0, journeyLimit * 60 - durationSeconds);
  const radiusMeters = Math.min(maxWalk, remaining) * WALKING_SPEED;
  return {
    stop: stopObject(store, key),
    journey: {
      kind: journey.legs.length > 1 ? 'transfer' : 'direct',
      departure: journey.departure,
      arrival: journey.arrival,
      durationSeconds,
      walkSeconds: journey.walkSeconds,
      waitSeconds: Math.max(0, journey.departure - startSeconds - journey.walkSeconds),
      transferWaitSeconds: journey.transferWaitSeconds,
    },
    circle: { radiusMeters },
    path: routePath(journey.legs, store),
    transferStops: journey.legs.slice(1).map((leg) => leg.walkFrom ?? stopAtRow(store, leg.board)),
  };
}

/** True when the first leg already passes a stop within 50 m that the transfer could walk to sooner. */
function hasEarlierWalk(
  store: TimetableStore,
  destination: Destination,
  journey: Journey,
  arrivalFor: (row: number, offset: number) => number,
) {
  const firstLeg = journey.legs[0],
    { offset } = firstLeg.trip,
    first = store.tripStart(firstLeg.trip.trip),
    start = store.rowPosition(firstLeg.board),
    end = store.rowPosition(firstLeg.end);
  for (let i = start; i <= end; i++) {
    const row = first + i;
    if (store.rowDropOff(row) !== 0) {
      continue;
    }
    const walkDistance = distance(stopAtRow(store, row), destination.stop),
      walkSeconds = walkDistance / WALKING_SPEED;
    if (walkDistance <= 50 && arrivalFor(row, offset) + walkSeconds <= journey.arrival) {
      return true;
    }
  }
  return false;
}

/** Drops transfer destinations that a direct walk from an earlier stop of the first trip beats. */
export function visibleDestinations(
  store: TimetableStore,
  selected: Destination[],
  journeys: Map<number, Journey>,
  arrivalFor: (row: number, offset: number) => number = (row, offset) =>
    arrivalAt(store, row, offset),
): Destination[] {
  return selected.filter(
    (destination) =>
      destination.journey.kind !== 'transfer' ||
      !hasEarlierWalk(
        store,
        destination,
        journeys.get(store.stopIndex(destination.stop.provider, destination.stop.id))!,
        arrivalFor,
      ),
  );
}

/** Origin walk radius in metres; walk seconds capped by the journey limit. */
export function homeWalkRadiusMeters(maxWalkSeconds: number, journeyLimit: number): number {
  return Math.min(maxWalkSeconds, journeyLimit * 60) * WALKING_SPEED;
}

export function buildIsochrones(
  origin: Point,
  maxWalk: number,
  journeyLimit: number,
  selected: Destination[],
) {
  const contourSources = selected.map((item) => ({
    point: { latitude: item.stop.latitude, longitude: item.stop.longitude },
    minutes: item.journey.durationSeconds / 60,
  }));
  const contours = buildContours(
    [
      { point: origin, minutes: 0, radiusMeters: homeWalkRadiusMeters(maxWalk, journeyLimit) },
      ...contourSources.map((source) => ({
        ...source,
        radiusMeters:
          Math.min(maxWalk, Math.max(0, journeyLimit * 60 - source.minutes * 60)) * WALKING_SPEED,
      })),
    ],
    journeyLimit,
  );
  return { contourSources, contours };
}
