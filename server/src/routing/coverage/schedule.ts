import type { TimingMode } from '@ksojecki/transport-heat-map-shared';
import type { TimetableStore } from '../timetable-store/load.ts';
import {
  timeBucketForSeconds,
  type ObservedDayType,
  type ObservedDelayProfiles,
} from './observed-delays.ts';

// Offset of the previous service day; a virtual trip replays a store trip shifted by this much.
export const PREVIOUS_DAY = -86400;
const FULL_FROM = -(2 ** 31);
const FULL_TO = 2 ** 31 - 1;
export const noDepartures = new Uint32Array(0);

// Unparsable values are 255 and restrict nothing, like the old string check.
export const restricted = (type: number) => type >= 1 && type <= 4;
export const departureAt = (store: TimetableStore, row: number, offset: number) =>
  store.rowDeparture(row) + offset;
export const arrivalAt = (store: TimetableStore, row: number, offset: number) =>
  store.rowArrival(row) + offset;

// Entry = row * 2 + (offset === 0 ? 0 : 1).
export const entryRow = (entry: number) => Math.floor(entry / 2);
export const entryOffset = (entry: number) => (entry % 2 ? PREVIOUS_DAY : 0);

export type Schedule = {
  isActiveStop: (stop: number) => boolean;
  stopDepartures: (stop: number) => Uint32Array;
  firstFrom: (entries: Uint32Array, bound: number) => number;
  retained: (trip: number, offset: number) => boolean;
  departureAt: (row: number, offset: number) => number;
  arrivalAt: (row: number, offset: number) => number;
};

type ScheduleContext = {
  store: TimetableStore;
  tripFlags: (trip: number) => number;
  startSeconds: number;
  deadline: number;
  departureAt: (row: number, offset: number) => number;
  arrivalAt: (row: number, offset: number) => number;
  boardWindowPad: number;
};

/** Merges two sorted entry lists by (departure, trip); ties go to the first list. */
function mergeDepartures(ctx: ScheduleContext, first: Uint32Array, second: Uint32Array) {
  const depOf = (entry: number) => ctx.departureAt(entryRow(entry), entryOffset(entry));
  const tripOf = (entry: number) => ctx.store.rowTrip(entryRow(entry));
  const entries = new Uint32Array(first.length + second.length);
  let i = 0,
    j = 0;
  for (let k = 0; k < entries.length; k++) {
    const takeFirst =
      j >= second.length ||
      (i < first.length &&
        (depOf(first[i]) - depOf(second[j]) || tripOf(first[i]) - tripOf(second[j])) <= 0);
    entries[k] = takeFirst ? first[i++] : second[j++];
  }
  return entries;
}

// Filters one offset's rows and encodes them in a single pass.
function boardable(ctx: ScheduleContext, stop: number, bit: number) {
  const offset = bit ? PREVIOUS_DAY : 0;
  // Filtering by trip inside the store skips the many trips that do not run that day.
  const rows = ctx.store.departuresAt(
    stop,
    FULL_FROM - offset,
    ctx.deadline + ctx.boardWindowPad - offset,
    (trip) => (ctx.tripFlags(trip) & (1 << bit)) !== 0,
  );
  const out = new Uint32Array(rows.length);
  for (let i = 0; i < rows.length; i++) {
    out[i] = rows[i] * 2 + bit;
  }
  if (ctx.boardWindowPad > 0 && out.length > 1) {
    out.sort(
      (a, b) =>
        ctx.departureAt(entryRow(a), entryOffset(a)) -
          ctx.departureAt(entryRow(b), entryOffset(b)) ||
        ctx.store.rowTrip(entryRow(a)) - ctx.store.rowTrip(entryRow(b)),
    );
  }
  return out;
}

function stopDepartures(ctx: ScheduleContext, cache: Map<number, Uint32Array>, stop: number) {
  let entries = cache.get(stop);
  if (!entries) {
    entries = mergeDepartures(ctx, boardable(ctx, stop, 0), boardable(ctx, stop, 1));
    cache.set(stop, entries);
  }
  return entries;
}

function isActiveStop(ctx: ScheduleContext, cache: Map<number, boolean>, stop: number) {
  if (stop < 0) {
    return false;
  }
  let active = cache.get(stop);
  if (active === undefined) {
    active =
      ctx.store.departuresAt(stop, FULL_FROM, FULL_TO, (trip) => ctx.tripFlags(trip) !== 0).length >
      0;
    cache.set(stop, active);
  }
  return active;
}

// Old code pruned trips without a boardable departure in the window; only a board before the window start can hit one.
function retained(ctx: ScheduleContext, cache: Map<number, boolean>, trip: number, offset: number) {
  const cacheKey = trip * 2 + (offset ? 1 : 0);
  let keep = cache.get(cacheKey);
  if (keep === undefined) {
    keep = false;
    const { store } = ctx;
    const first = store.tripStart(trip);
    for (let r = first; r < first + store.tripLength(trip) && !keep; r++) {
      const d = ctx.departureAt(r, offset);
      keep = d >= ctx.startSeconds && d <= ctx.deadline && !restricted(store.rowPickup(r));
    }
    cache.set(cacheKey, keep);
  }
  return keep;
}

// First entry whose departure is >= bound, like the old binary search.
function firstFrom(ctx: ScheduleContext, entries: Uint32Array, bound: number) {
  let low = 0,
    high = entries.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    const entry = entries[mid];
    if (ctx.departureAt(entryRow(entry), entryOffset(entry)) < bound) {
      low = mid + 1;
    } else {
      high = mid;
    }
  }
  return low;
}

function buildObservedTripTimes(
  store: TimetableStore,
  profiles: ObservedDelayProfiles,
  dayType: ObservedDayType,
  mode: 'typical' | 'pessimistic',
  trip: number,
  offset: number,
): { arrivals: Int32Array; departures: Int32Array } {
  const first = store.tripStart(trip);
  const length = store.tripLength(trip);
  const provider = store.tripProvider(trip);
  const routeId = store.tripRouteId(trip);
  const arrivals = new Int32Array(length);
  const departures = new Int32Array(length);

  for (let i = 0; i < length; i++) {
    const row = first + i;
    const baseArr = store.rowArrival(row) + offset;
    const baseDep = store.rowDeparture(row) + offset;
    const stopId = store.stop(store.rowStop(row)).id;
    const delay = profiles.delaySeconds(
      provider,
      routeId,
      stopId,
      dayType,
      timeBucketForSeconds(baseDep),
      mode,
    );
    const clampedArr = i > 0 ? Math.max(baseArr + delay, departures[i - 1]) : baseArr + delay;
    arrivals[i] = clampedArr;
    departures[i] = Math.max(baseDep + delay, clampedArr);
  }
  return { arrivals, departures };
}

function createTimingLookup(
  store: TimetableStore,
  observed?: {
    profiles: ObservedDelayProfiles;
    dayType: ObservedDayType;
    previousDayType: ObservedDayType;
    mode: 'typical' | 'pessimistic';
  },
): {
  departureAt: (row: number, offset: number) => number;
  arrivalAt: (row: number, offset: number) => number;
  boardWindowPad: number;
} {
  if (!observed) {
    return {
      departureAt: (row, offset) => departureAt(store, row, offset),
      arrivalAt: (row, offset) => arrivalAt(store, row, offset),
      boardWindowPad: 0,
    };
  }
  const tripCache = new Map<number, { arrivals: Int32Array; departures: Int32Array } | null>();
  const getTrip = (trip: number, offset: number) => {
    const key = trip * 2 + (offset ? 1 : 0);
    let cached = tripCache.get(key);
    if (cached === undefined) {
      cached = observed.profiles.hasProvider(store.tripProvider(trip))
        ? buildObservedTripTimes(
            store,
            observed.profiles,
            offset < 0 ? observed.previousDayType : observed.dayType,
            observed.mode,
            trip,
            offset,
          )
        : null;
      tripCache.set(key, cached);
    }
    return cached;
  };
  return {
    departureAt: (row, offset) => {
      const adjusted = getTrip(store.rowTrip(row), offset);
      return adjusted
        ? adjusted.departures[store.rowPosition(row)]
        : departureAt(store, row, offset);
    },
    arrivalAt: (row, offset) => {
      const adjusted = getTrip(store.rowTrip(row), offset);
      return adjusted ? adjusted.arrivals[store.rowPosition(row)] : arrivalAt(store, row, offset);
    },
    boardWindowPad: 3600,
  };
}

/**
 * Per-request departure index. serviceFlags bit0 = service runs today, bit1 = it runs on the
 * previous day; the caches only memoise values derived from the store.
 */
export function createSchedule(
  store: TimetableStore,
  input: {
    serviceFlags: Uint8Array;
    includeRail: boolean;
    startSeconds: number;
    deadline: number;
    timingMode?: TimingMode;
    dayType?: ObservedDayType;
    previousDayType?: ObservedDayType;
    observedDelays?: ObservedDelayProfiles;
  },
): Schedule {
  const { serviceFlags, includeRail } = input;
  const observed =
    input.observedDelays && input.dayType && input.timingMode && input.timingMode !== 'scheduled'
      ? {
          profiles: input.observedDelays,
          dayType: input.dayType,
          previousDayType: input.previousDayType ?? input.dayType,
          mode: input.timingMode,
        }
      : undefined;
  const timing = createTimingLookup(store, observed);
  const ctx: ScheduleContext = {
    store,
    tripFlags: (trip) =>
      includeRail || store.tripNonRail(trip) ? serviceFlags[store.tripService(trip)] : 0,
    startSeconds: input.startSeconds,
    deadline: input.deadline,
    ...timing,
  };
  const stopActive = new Map<number, boolean>();
  const departuresCache = new Map<number, Uint32Array>();
  const retainedCache = new Map<number, boolean>();
  return {
    isActiveStop: (stop) => isActiveStop(ctx, stopActive, stop),
    stopDepartures: (stop) => stopDepartures(ctx, departuresCache, stop),
    firstFrom: (entries, bound) => firstFrom(ctx, entries, bound),
    retained: (trip, offset) => retained(ctx, retainedCache, trip, offset),
    departureAt: timing.departureAt,
    arrivalAt: timing.arrivalAt,
  };
}
