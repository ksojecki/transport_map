// oxlint-disable max-depth, max-lines, max-lines-per-function, max-statements, complexity -- Keep the behavior-sensitive routing port intact.
import { buildContours, type Point } from '@ksojecki/transport-heat-map-shared';
import type { TimetableStore } from './timetable-store-load.ts';

const WALKING_SPEED = 1.2;
const TRANSFER_WALK_SECONDS = 120;
const BUCKET_SIZE = 0.001;
type Stop = Point & { id: string; provider: string; name: string };
// A virtual trip is a store trip replayed with a service-day offset (0 today, -86400 previous day).
type Vtrip = { trip: number; offset: number };
type Leg = { trip: Vtrip; board: number; end: number; walkFrom?: Stop };
type Journey = {
  arrival: number;
  departure: number;
  walkSeconds: number;
  transferWaitSeconds: number;
  legs: Leg[];
};
type StopIndex = { buckets: Map<string, Stop[]> };
const stopIndexes = new WeakMap<TimetableStore, StopIndex>();
const stopObjects = new WeakMap<TimetableStore, Stop[]>();
// Response key order is id, provider, name, latitude, longitude; the store's differs.
function stopObject(store: TimetableStore, index: number): Stop {
  let list = stopObjects.get(store);
  if (!list) {
    list = [];
    stopObjects.set(store, list);
  }
  if (!list[index]) {
    const s = store.stop(index);
    list[index] = {
      id: s.id,
      provider: s.provider,
      name: s.name,
      latitude: s.latitude,
      longitude: s.longitude,
    };
  }
  return list[index];
}
function stopIndexFor(store: TimetableStore): StopIndex {
  let index = stopIndexes.get(store);
  if (!index) {
    const buckets = new Map<string, Stop[]>();
    for (const i of store.stopGridOrder()) {
      const stop = stopObject(store, i),
        key = `${Math.floor(stop.latitude / BUCKET_SIZE)}|${Math.floor(stop.longitude / BUCKET_SIZE)}`,
        bucket = buckets.get(key) ?? [];
      bucket.push(stop);
      buckets.set(key, bucket);
    }
    index = { buckets };
    stopIndexes.set(store, index);
  }
  return index;
}
// Unparsable values are 255 and restrict nothing, like the old string check.
const restricted = (type: number) => type >= 1 && type <= 4;
const rad = (n: number) => (n * Math.PI) / 180;
function distance(a: Point, b: Point): number {
  const dLat = rad(b.latitude - a.latitude),
    dLon = rad(b.longitude - a.longitude),
    x =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}
function previousDate(value: string): string {
  const date = new Date(`${value}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

export function getTravelAvailability(store: TimetableStore, includeRail = true) {
  return { ...store.availability(includeRail) };
}
function routePath(legs: Leg[], store: TimetableStore) {
  const path: Array<Record<string, unknown>> = [];
  for (const leg of legs) {
    if (leg.walkFrom) {
      const boardStop = stopObject(store, store.rowStop(leg.board));
      path.push({
        kind: 'transfer_walk',
        fromStopId: leg.walkFrom.id,
        toStopId: boardStop.id,
        from: { latitude: leg.walkFrom.latitude, longitude: leg.walkFrom.longitude },
        to: { latitude: boardStop.latitude, longitude: boardStop.longitude },
      });
    }
    const trip = leg.trip.trip,
      start = store.rowPosition(leg.board),
      end = store.rowPosition(leg.end),
      first = store.tripStart(trip);
    for (let i = start; i >= 0 && i < end; i++) {
      const from = stopObject(store, store.rowStop(first + i)),
        to = stopObject(store, store.rowStop(first + i + 1));
      path.push({
        kind: 'ride',
        provider: store.tripProvider(trip),
        routeId: store.tripRouteId(trip),
        routeName: store.tripRouteName(trip),
        routeType: store.tripRouteType(trip),
        tripId: store.tripId(trip),
        fromStopId: from.id,
        toStopId: to.id,
        from: { latitude: from.latitude, longitude: from.longitude },
        to: { latitude: to.latitude, longitude: to.longitude },
      });
    }
  }
  return path;
}

export function calculateCoverage(
  store: TimetableStore,
  input: {
    latitude: number;
    longitude: number;
    date: string;
    time: string;
    journeyLimit: number;
    walkMinutes: number;
    minimumTransfer: number;
    includeTransfers: boolean;
    includeRail?: boolean;
  },
) {
  const includeRail = input.includeRail ?? true;
  const coverage = store
    .coverageBounds(includeRail)
    .map(({ provider, start, end }) => ({
      provider,
      start: start?.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3') ?? null,
      end: end?.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3') ?? null,
      status:
        start &&
        end &&
        input.date.replaceAll('-', '') >= start &&
        input.date.replaceAll('-', '') <= end
          ? 'covered'
          : 'outside_coverage',
    }))
    .filter((item) => item.start && item.end);
  const covered = coverage.some((item) => item.status === 'covered');
  const startSeconds = Number(input.time.slice(0, 2)) * 3600 + Number(input.time.slice(3, 5)) * 60;
  const deadline = startSeconds + input.journeyLimit * 60;
  // Per-request view of the day: bit0 = service runs today, bit1 = it runs on the previous day.
  const serviceFlags = new Uint8Array(store.serviceCount);
  let hasActive = false;
  if (covered) {
    for (const [date, bit] of [
      [input.date, 1],
      [previousDate(input.date), 2],
    ] as const) {
      for (const service of store.activeServiceIndices(Number(date.replaceAll('-', '')))) {
        serviceFlags[service] |= bit;
      }
    }
    for (let s = 0; s < serviceFlags.length; s++) {
      hasActive ||= serviceFlags[s] !== 0 && store.serviceHasRows(s, includeRail);
    }
  }
  const railOk = (trip: number) => includeRail || store.tripNonRail(trip);
  const tripFlags = (trip: number) => (railOk(trip) ? serviceFlags[store.tripService(trip)] : 0);
  const vdep = (row: number, offset: number) => store.rowDeparture(row) + offset;
  const varr = (row: number, offset: number) => store.rowArrival(row) + offset;
  const FULL_FROM = -(2 ** 31),
    FULL_TO = 2 ** 31 - 1;
  const stopActive = new Map<number, boolean>();
  const isActiveStop = (stop: number) => {
    if (stop < 0) {
      return false;
    }
    let active = stopActive.get(stop);
    if (active === undefined) {
      active = false;
      active =
        store.departuresAt(stop, FULL_FROM, FULL_TO, (trip) => tripFlags(trip) !== 0).length > 0;
      stopActive.set(stop, active);
    }
    return active;
  };
  // Entry = row * 2 + (offset === 0 ? 0 : 1). Order (departure, trip, offset 0 first, row) equals the
  // old insertion order (trip, offset, row) plus a stable sort by departure.
  const departuresCache = new Map<number, Uint32Array>();
  const noDepartures = new Uint32Array(0);
  // Filters one offset's rows and encodes them in a single pass.
  const boardable = (stop: number, bit: number) => {
    const offset = bit ? -86400 : 0;
    // Filtering by trip inside the store skips the many trips that do not run that day.
    const rows = store.departuresAt(
      stop,
      FULL_FROM - offset,
      deadline - offset,
      (trip) => (tripFlags(trip) & (1 << bit)) !== 0,
    );
    const out = new Uint32Array(rows.length);
    for (let i = 0; i < rows.length; i++) {
      out[i] = rows[i] * 2 + bit;
    }
    return out;
  };
  const stopDepartures = (stop: number) => {
    let entries = departuresCache.get(stop);
    if (!entries) {
      const first = boardable(stop, 0),
        second = boardable(stop, 1);
      const depOf = (entry: number) => vdep(Math.floor(entry / 2), entry % 2 ? -86400 : 0);
      const tripOf = (entry: number) => store.rowTrip(Math.floor(entry / 2));
      entries = new Uint32Array(first.length + second.length);
      let i = 0,
        j = 0;
      for (let k = 0; k < entries.length; k++) {
        const takeFirst =
          j >= second.length ||
          (i < first.length &&
            (depOf(first[i]) - depOf(second[j]) || tripOf(first[i]) - tripOf(second[j])) <= 0);
        entries[k] = takeFirst ? first[i++] : second[j++];
      }
      departuresCache.set(stop, entries);
    }
    return entries;
  };
  // Old code pruned trips without a boardable departure in the window; only a board before the window start can hit one.
  const retainedCache = new Map<number, boolean>();
  const retained = (trip: number, offset: number) => {
    const cacheKey = trip * 2 + (offset ? 1 : 0);
    let keep = retainedCache.get(cacheKey);
    if (keep === undefined) {
      keep = false;
      const first = store.tripStart(trip);
      for (let r = first; r < first + store.tripLength(trip) && !keep; r++) {
        const d = vdep(r, offset);
        keep = d >= startSeconds && d <= deadline && !restricted(store.rowPickup(r));
      }
      retainedCache.set(cacheKey, keep);
    }
    return keep;
  };
  const origin: Point = { latitude: input.latitude, longitude: input.longitude };
  const maxWalk = input.walkMinutes * 60;
  const bucketSize = BUCKET_SIZE;
  const { buckets } = stopIndexFor(store);
  const within = (point: Point, maxDistance: number) => {
    const latRange = Math.ceil(maxDistance / 111_000 / bucketSize) + 1;
    const lonRange =
      Math.ceil(
        maxDistance / (111_000 * Math.max(0.01, Math.cos(rad(point.latitude)))) / bucketSize,
      ) + 1;
    const nearbyStops: Array<{ stop: Stop; walkSeconds: number }> = [];
    const latBucket = Math.floor(point.latitude / bucketSize),
      lonBucket = Math.floor(point.longitude / bucketSize);
    for (let lat = latBucket - latRange; lat <= latBucket + latRange; lat++) {
      for (let lon = lonBucket - lonRange; lon <= lonBucket + lonRange; lon++) {
        for (const stop of buckets.get(`${lat}|${lon}`) ?? []) {
          const walkSeconds = distance(point, stop) / WALKING_SPEED;
          if (walkSeconds <= maxDistance / WALKING_SPEED) {
            nearbyStops.push({ stop, walkSeconds });
          }
        }
      }
    }
    return nearbyStops;
  };
  const origins = within(origin, maxWalk * WALKING_SPEED).filter(
    ({ stop, walkSeconds }) =>
      walkSeconds <= input.journeyLimit * 60 &&
      isActiveStop(store.stopIndex(stop.provider, stop.id)),
  );
  // Keyed by store stop index; the maps keep the insertion order the string keys had.
  const direct = new Map<number, Journey>(),
    transfers = new Map<number, Journey>();
  const nearby = new Map<number, Array<{ stop: Stop; walkSeconds: number }>>();
  const walkTransfer = input.minimumTransfer * 60;
  // Checked before building a Journey: most candidates never beat the best.
  const improves = (map: Map<number, Journey>, key: number, arrival: number) => {
    const current = map.get(key);
    return !current || arrival < current.arrival;
  };
  const stopAt = (row: number) => stopObject(store, store.rowStop(row));
  // First entry whose departure is >= bound, like the old binary search.
  const firstFrom = (entries: Uint32Array, bound: number) => {
    let low = 0,
      high = entries.length;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if (vdep(Math.floor(entries[mid] / 2), entries[mid] % 2 ? -86400 : 0) < bound) {
        low = mid + 1;
      } else {
        high = mid;
      }
    }
    return low;
  };
  for (const { stop: originStop, walkSeconds: originWalk } of origins) {
    const originIndex = store.stopIndex(originStop.provider, originStop.id);
    const departures = originIndex < 0 ? noDepartures : stopDepartures(originIndex);
    const low = firstFrom(departures, startSeconds + originWalk);
    for (let k = low; k < departures.length; k++) {
      const boardRow = Math.floor(departures[k] / 2),
        offset = departures[k] % 2 ? -86400 : 0,
        boardDeparture = vdep(boardRow, offset);
      if (boardDeparture > deadline) {
        break;
      }
      if (restricted(store.rowPickup(boardRow))) {
        continue;
      }
      const tripIndex = store.rowTrip(boardRow),
        first = store.tripStart(tripIndex),
        length = store.tripLength(tripIndex),
        index = boardRow - first;
      const vtrip: Vtrip = { trip: tripIndex, offset };
      const firstLeg: Leg = { trip: vtrip, board: boardRow, end: boardRow };
      for (let i = index + 1; i < length; i++) {
        const endRow = first + i,
          endArrival = varr(endRow, offset);
        if (endArrival > deadline) {
          break;
        }
        if (restricted(store.rowDropOff(endRow))) {
          continue;
        }
        const endKey = store.rowStop(endRow);
        if (improves(direct, endKey, endArrival)) {
          direct.set(endKey, {
            arrival: endArrival,
            departure: boardDeparture,
            walkSeconds: originWalk,
            transferWaitSeconds: 0,
            legs: [{ ...firstLeg, end: endRow }],
          });
        }
        if (input.includeTransfers) {
          const endStop = stopObject(store, endKey);
          let near = nearby.get(endKey);
          if (!near) {
            near = within(endStop, TRANSFER_WALK_SECONDS * WALKING_SPEED);
            nearby.set(endKey, near);
          }
          for (const candidate of near) {
            const ready = endArrival + candidate.walkSeconds + walkTransfer;
            const candidateIndex = store.stopIndex(candidate.stop.provider, candidate.stop.id);
            const nextDepartures =
              candidateIndex < 0 ? noDepartures : stopDepartures(candidateIndex);
            const nextLow = firstFrom(nextDepartures, ready);
            for (let nextIndex = nextLow; nextIndex < nextDepartures.length; nextIndex++) {
              const nextRow = Math.floor(nextDepartures[nextIndex] / 2),
                nextOffset = nextDepartures[nextIndex] % 2 ? -86400 : 0,
                nextDeparture = vdep(nextRow, nextOffset);
              if (nextDeparture > deadline) {
                break;
              }
              const nextTrip = store.rowTrip(nextRow);
              if (
                (store.tripId(nextTrip) === store.tripId(tripIndex) &&
                  store.tripProvider(nextTrip) === store.tripProvider(tripIndex)) ||
                restricted(store.rowPickup(nextRow)) ||
                (nextDeparture < startSeconds && !retained(nextTrip, nextOffset))
              ) {
                continue;
              }
              const secondFirst = store.tripStart(nextTrip),
                secondLength = store.tripLength(nextTrip);
              for (let j = nextRow - secondFirst + 1; j < secondLength; j++) {
                const finalRow = secondFirst + j,
                  finalArrival = varr(finalRow, nextOffset);
                if (finalArrival > deadline) {
                  break;
                }
                if (restricted(store.rowDropOff(finalRow))) {
                  continue;
                }
                const finalKey = store.rowStop(finalRow);
                if (!improves(transfers, finalKey, finalArrival)) {
                  continue;
                }
                transfers.set(finalKey, {
                  arrival: finalArrival,
                  departure: boardDeparture,
                  walkSeconds: originWalk + candidate.walkSeconds,
                  transferWaitSeconds: Math.max(
                    0,
                    nextDeparture - endArrival - candidate.walkSeconds,
                  ),
                  legs: [
                    { ...firstLeg, end: endRow },
                    {
                      trip: { trip: nextTrip, offset: nextOffset },
                      board: nextRow,
                      end: finalRow,
                      walkFrom: candidate.stop.id === endStop.id ? undefined : endStop,
                    },
                  ],
                });
              }
            }
          }
        }
      }
    }
  }
  const destinations = [],
    selectedJourneys = new Map<number, Journey>();
  for (const key of new Set([
    ...direct.keys(),
    ...(input.includeTransfers ? transfers.keys() : []),
  ])) {
    const directJourney = direct.get(key),
      transferJourney = input.includeTransfers ? transfers.get(key) : undefined;
    const journey =
      !transferJourney || (directJourney && directJourney.arrival <= transferJourney.arrival)
        ? directJourney!
        : transferJourney;
    const stop = stopObject(store, key);
    selectedJourneys.set(key, journey);
    const durationSeconds = journey.arrival - startSeconds,
      remaining = Math.max(0, input.journeyLimit * 60 - durationSeconds);
    const radiusMeters = Math.min(maxWalk, remaining * WALKING_SPEED);
    const kind = journey.legs.length > 1 ? 'transfer' : 'direct';
    destinations.push({
      stop,
      journey: {
        kind,
        departure: journey.departure,
        arrival: journey.arrival,
        durationSeconds,
        walkSeconds: journey.walkSeconds,
        waitSeconds: Math.max(0, journey.departure - startSeconds - journey.walkSeconds),
        transferWaitSeconds: journey.transferWaitSeconds,
      },
      circle: { radiusMeters },
      path: routePath(journey.legs, store),
      transferStops: journey.legs.slice(1).map((leg) => leg.walkFrom ?? stopAt(leg.board)),
    });
  }
  const selected = destinations.toSorted((a, b) => a.journey.arrival - b.journey.arrival);
  const visible = selected.filter((destination) => {
    if (destination.journey.kind !== 'transfer') {
      return true;
    }
    const journey = selectedJourneys.get(
      store.stopIndex(destination.stop.provider, destination.stop.id),
    )!;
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
      const walkDistance = distance(stopAt(row), destination.stop),
        walkSeconds = walkDistance / WALKING_SPEED;
      if (walkDistance <= 50 && varr(row, offset) + walkSeconds <= journey.arrival) {
        return false;
      }
    }
    return true;
  });
  const counted = {
    direct: visible.filter((item) => item.journey.kind === 'direct').length,
    transfers: visible.filter((item) => item.journey.kind === 'transfer').length,
    origins: origins.length,
  };
  const homeWalk =
    selected.length > 0
      ? [{ point: origin, minutes: 0, radiusMeters: maxWalk * WALKING_SPEED }]
      : [];
  const contourSources = selected.map((item) => ({
    point: { latitude: item.stop.latitude, longitude: item.stop.longitude },
    minutes: item.journey.durationSeconds / 60,
  }));
  const contours = buildContours(
    [
      ...homeWalk,
      ...contourSources.map((source) => ({
        ...source,
        radiusMeters: Math.min(
          maxWalk,
          Math.max(0, input.journeyLimit * 60 - source.minutes * 60) * WALKING_SPEED,
        ),
      })),
    ],
    input.journeyLimit,
  );
  const status = !covered
    ? 'outside_coverage'
    : !hasActive
      ? 'no_active_service'
      : origins.length === 0
        ? 'no_origin_stops'
        : 'ok';
  return {
    status,
    date: input.date,
    time: input.time,
    coverage: {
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
      providers: coverage,
    },
    counts: counted,
    originWalk: { center: origin, radiusMeters: maxWalk },
    originStops: origins.map(({ stop, walkSeconds }) => ({ ...stop, walkSeconds })),
    destinations: visible,
    contourSources,
    contours,
  };
}
