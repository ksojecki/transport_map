import GtfsRealtimeBindings from 'gtfs-realtime-bindings';

export type ScheduleRelationship = 'SCHEDULED' | 'SKIPPED' | 'NO_DATA' | 'CANCELED' | 'UNSCHEDULED';

export interface TripUpdateObservation {
  readonly provider: string;
  readonly serviceDate: string;
  readonly tripId: string;
  readonly routeId: string | null;
  readonly stopId: string;
  readonly stopSequence: number;
  readonly arrivalDelaySec: number | null;
  readonly departureDelaySec: number | null;
  readonly scheduleRelationship: ScheduleRelationship;
}

export interface ParsedFeedMessage {
  readonly entityCount: number;
  readonly observations: readonly TripUpdateObservation[];
}

const { transit_realtime: transitRealtime } = GtfsRealtimeBindings;
const TRIP_REL = transitRealtime.TripDescriptor.ScheduleRelationship;
const STOP_REL = transitRealtime.TripUpdate.StopTimeUpdate.ScheduleRelationship;

function formatIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function parseServiceDate(startDate: string | null | undefined, fallback: Date): string {
  if (startDate && /^\d{8}$/.test(startDate)) {
    return `${startDate.slice(0, 4)}-${startDate.slice(4, 6)}-${startDate.slice(6, 8)}`;
  }
  return formatIsoDate(fallback);
}

function mapTripRelationship(value: number | null | undefined): ScheduleRelationship {
  if (value === TRIP_REL.CANCELED) {
    return 'CANCELED';
  }
  if (value === TRIP_REL.UNSCHEDULED) {
    return 'UNSCHEDULED';
  }
  return 'SCHEDULED';
}

function mapStopRelationship(
  stopRel: number | null | undefined,
  tripRel: ScheduleRelationship,
): ScheduleRelationship {
  if (tripRel === 'CANCELED') {
    return 'CANCELED';
  }
  if (stopRel === STOP_REL.SKIPPED) {
    return 'SKIPPED';
  }
  if (stopRel === STOP_REL.NO_DATA) {
    return 'NO_DATA';
  }
  return tripRel;
}

function observationKey(obs: TripUpdateObservation): string {
  return `${obs.provider}\0${obs.serviceDate}\0${obs.tripId}\0${obs.stopId}\0${obs.stopSequence}`;
}

function toNullableInt(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? Math.trunc(value) : null;
}

function extractTripObservations(
  provider: string,
  tripUpdate: GtfsRealtimeBindings.transit_realtime.ITripUpdate,
  fallbackDate: Date,
): TripUpdateObservation[] {
  const tripId = tripUpdate.trip?.tripId;
  if (!tripId) {
    return [];
  }
  const serviceDate = parseServiceDate(tripUpdate.trip?.startDate, fallbackDate);
  const routeId = tripUpdate.trip?.routeId || null;
  const tripRel = mapTripRelationship(tripUpdate.trip?.scheduleRelationship);
  const stopUpdates = tripUpdate.stopTimeUpdate ?? [];

  if (stopUpdates.length === 0 && tripRel === 'CANCELED') {
    return [
      {
        provider,
        serviceDate,
        tripId,
        routeId,
        stopId: 'TRIP_CANCELED',
        stopSequence: 0,
        arrivalDelaySec: null,
        departureDelaySec: null,
        scheduleRelationship: 'CANCELED',
      },
    ];
  }

  return stopUpdates.flatMap((stu, index) => {
    const stopId = stu.stopId || '';
    const stopSequence = typeof stu.stopSequence === 'number' ? stu.stopSequence : index;
    if (!stopId && stopSequence === 0) {
      return [];
    }
    return [
      {
        provider,
        serviceDate,
        tripId,
        routeId,
        stopId: stopId || `seq:${stopSequence}`,
        stopSequence,
        arrivalDelaySec: toNullableInt(stu.arrival?.delay),
        departureDelaySec: toNullableInt(stu.departure?.delay),
        scheduleRelationship: mapStopRelationship(stu.scheduleRelationship, tripRel),
      },
    ];
  });
}

export function parseTripUpdatesFeed(
  provider: string,
  bytes: Uint8Array,
  now: Date = new Date(),
): ParsedFeedMessage {
  const feed = transitRealtime.FeedMessage.decode(bytes);
  const deduped = new Map<string, TripUpdateObservation>();

  for (const entity of feed.entity) {
    if (!entity.tripUpdate) {
      continue;
    }
    for (const obs of extractTripObservations(provider, entity.tripUpdate, now)) {
      deduped.set(observationKey(obs), obs);
    }
  }

  return {
    entityCount: feed.entity.length,
    observations: [...deduped.values()],
  };
}
