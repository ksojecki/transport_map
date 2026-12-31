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

// shortcut: ids of some night-line trips (4xx, about 01:10-04:51) carry the next calendar day, not the GTFS service day; join the static timetable if day types at night must be exact.
const GDANSK_TRIP_ID_PATTERN = /^(.+)(20\d{6})\d{4}_/;
const GDYNIA_TRIP_ID_PATTERN = /^(\d+)_/;

interface TripIdFields {
  readonly routeId: string | null;
  readonly startDate: string | null;
}

function parseTripIdFields(provider: string, tripId: string): TripIdFields {
  if (provider === 'gdansk') {
    const match = GDANSK_TRIP_ID_PATTERN.exec(tripId);
    return { routeId: match?.[1] ?? null, startDate: match?.[2] ?? null };
  }
  if (provider === 'gdynia') {
    const match = GDYNIA_TRIP_ID_PATTERN.exec(tripId);
    return { routeId: match?.[1] ?? null, startDate: null };
  }
  return { routeId: null, startDate: null };
}

function toIsoServiceDate(startDate: string | null | undefined): string | null {
  if (startDate && /^\d{8}$/.test(startDate)) {
    return `${startDate.slice(0, 4)}-${startDate.slice(4, 6)}-${startDate.slice(6, 8)}`;
  }
  return null;
}

function resolveServiceDate(
  feedStartDate: string | null | undefined,
  idStartDate: string | null,
  now: Date,
): string {
  return (
    toIsoServiceDate(feedStartDate) ??
    toIsoServiceDate(idStartDate) ??
    now.toLocaleDateString('sv-SE', { timeZone: 'Europe/Warsaw' })
  );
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

function resolveTripIdentity(
  provider: string,
  tripUpdate: GtfsRealtimeBindings.transit_realtime.ITripUpdate,
  now: Date,
): { serviceDate: string; routeId: string | null } {
  const idFields = parseTripIdFields(provider, tripUpdate.trip?.tripId ?? '');
  return {
    serviceDate: resolveServiceDate(tripUpdate.trip?.startDate, idFields.startDate, now),
    routeId: tripUpdate.trip?.routeId || idFields.routeId || null,
  };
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
  const { serviceDate, routeId } = resolveTripIdentity(provider, tripUpdate, fallbackDate);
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
