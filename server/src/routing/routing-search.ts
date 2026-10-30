import type { TimetableStore } from './timetable-store-load.ts';
import {
  nearbyStops,
  stopObject,
  WALKING_SPEED,
  type NearbyStop,
  type Stop,
} from './routing-stops.ts';
import {
  arrivalAt,
  departureAt,
  entryOffset,
  entryRow,
  noDepartures,
  restricted,
  type Schedule,
} from './routing-schedule.ts';
import type { Journey, Leg } from './routing-types.ts';

const TRANSFER_WALK_SECONDS = 120;

export type SearchInput = {
  includeTransfers: boolean;
  minimumTransfer: number;
  startSeconds: number;
  deadline: number;
};

type SearchState = SearchInput & {
  store: TimetableStore;
  schedule: Schedule;
  walkTransfer: number;
  direct: Map<number, Journey>;
  transfers: Map<number, Journey>;
  nearby: Map<number, NearbyStop[]>;
};

/** The trip being ridden from the origin, up to the stop where the search gets off. */
type Ride = {
  firstLeg: Leg;
  tripIndex: number;
  boardDeparture: number;
  originWalk: number;
  endRow: number;
  endArrival: number;
};

/** A second trip boarded at a transfer stop. */
type Transfer = {
  candidate: NearbyStop;
  endStop: Stop;
  nextRow: number;
  nextOffset: number;
  nextDeparture: number;
  nextTrip: number;
};

// Checked before building a Journey: most candidates never beat the best.
const improves = (map: Map<number, Journey>, key: number, arrival: number) => {
  const current = map.get(key);
  return !current || arrival < current.arrival;
};

function recordDirect(state: SearchState, ride: Ride) {
  const endKey = state.store.rowStop(ride.endRow);
  if (improves(state.direct, endKey, ride.endArrival)) {
    state.direct.set(endKey, {
      arrival: ride.endArrival,
      departure: ride.boardDeparture,
      walkSeconds: ride.originWalk,
      transferWaitSeconds: 0,
      legs: [{ ...ride.firstLeg, end: ride.endRow }],
    });
  }
}

function recordTransfer(state: SearchState, ride: Ride, transfer: Transfer, finalRow: number) {
  const { store } = state;
  const finalArrival = arrivalAt(store, finalRow, transfer.nextOffset);
  const finalKey = store.rowStop(finalRow);
  if (!improves(state.transfers, finalKey, finalArrival)) {
    return;
  }
  const { candidate, endStop, nextRow, nextOffset, nextDeparture, nextTrip } = transfer;
  state.transfers.set(finalKey, {
    arrival: finalArrival,
    departure: ride.boardDeparture,
    walkSeconds: ride.originWalk + candidate.walkSeconds,
    transferWaitSeconds: Math.max(0, nextDeparture - ride.endArrival - candidate.walkSeconds),
    legs: [
      { ...ride.firstLeg, end: ride.endRow },
      {
        trip: { trip: nextTrip, offset: nextOffset },
        board: nextRow,
        end: finalRow,
        walkFrom: candidate.stop.id === endStop.id ? undefined : endStop,
      },
    ],
  });
}

function rideSecondTrip(state: SearchState, ride: Ride, transfer: Transfer) {
  const { store } = state;
  const secondFirst = store.tripStart(transfer.nextTrip),
    secondLength = store.tripLength(transfer.nextTrip);
  for (let j = transfer.nextRow - secondFirst + 1; j < secondLength; j++) {
    const finalRow = secondFirst + j;
    if (arrivalAt(store, finalRow, transfer.nextOffset) > state.deadline) {
      break;
    }
    if (restricted(store.rowDropOff(finalRow))) {
      continue;
    }
    recordTransfer(state, ride, transfer, finalRow);
  }
}

function canBoardTransfer(state: SearchState, ride: Ride, row: number, offset: number) {
  const { store } = state;
  const nextTrip = store.rowTrip(row);
  const departure = departureAt(store, row, offset);
  return !(
    (store.tripId(nextTrip) === store.tripId(ride.tripIndex) &&
      store.tripProvider(nextTrip) === store.tripProvider(ride.tripIndex)) ||
    restricted(store.rowPickup(row)) ||
    (departure < state.startSeconds && !state.schedule.retained(nextTrip, offset))
  );
}

function boardTransferTrips(state: SearchState, ride: Ride, candidate: NearbyStop, endStop: Stop) {
  const { store, schedule } = state;
  const ready = ride.endArrival + candidate.walkSeconds + state.walkTransfer;
  const candidateIndex = store.stopIndex(candidate.stop.provider, candidate.stop.id);
  const nextDepartures =
    candidateIndex < 0 ? noDepartures : schedule.stopDepartures(candidateIndex);
  for (
    let nextIndex = schedule.firstFrom(nextDepartures, ready);
    nextIndex < nextDepartures.length;
    nextIndex++
  ) {
    const entry = nextDepartures[nextIndex];
    const nextRow = entryRow(entry),
      nextOffset = entryOffset(entry),
      nextDeparture = departureAt(store, nextRow, nextOffset);
    if (nextDeparture > state.deadline) {
      break;
    }
    if (!canBoardTransfer(state, ride, nextRow, nextOffset)) {
      continue;
    }
    rideSecondTrip(state, ride, {
      candidate,
      endStop,
      nextRow,
      nextOffset,
      nextDeparture,
      nextTrip: store.rowTrip(nextRow),
    });
  }
}

function connectTransfers(state: SearchState, ride: Ride) {
  const { store } = state;
  const endKey = store.rowStop(ride.endRow);
  const endStop = stopObject(store, endKey);
  let near = state.nearby.get(endKey);
  if (!near) {
    near = nearbyStops(store, endStop, TRANSFER_WALK_SECONDS * WALKING_SPEED);
    state.nearby.set(endKey, near);
  }
  for (const candidate of near) {
    boardTransferTrips(state, ride, candidate, endStop);
  }
}

function alight(state: SearchState, ride: Ride) {
  recordDirect(state, ride);
  if (state.includeTransfers) {
    connectTransfers(state, ride);
  }
}

function rideFromBoard(state: SearchState, ride: Omit<Ride, 'endRow' | 'endArrival'>) {
  const { store, deadline } = state;
  const first = store.tripStart(ride.tripIndex),
    length = store.tripLength(ride.tripIndex),
    index = ride.firstLeg.board - first;
  for (let i = index + 1; i < length; i++) {
    const endRow = first + i;
    const endArrival = arrivalAt(store, endRow, ride.firstLeg.trip.offset);
    if (endArrival > deadline) {
      break;
    }
    if (restricted(store.rowDropOff(endRow))) {
      continue;
    }
    alight(state, { ...ride, endRow, endArrival });
  }
}

function boardRide(
  state: SearchState,
  origin: NearbyStop,
  boardRow: number,
  offset: number,
  boardDeparture: number,
) {
  const tripIndex = state.store.rowTrip(boardRow);
  rideFromBoard(state, {
    firstLeg: { trip: { trip: tripIndex, offset }, board: boardRow, end: boardRow },
    tripIndex,
    boardDeparture,
    originWalk: origin.walkSeconds,
  });
}

function searchOrigin(state: SearchState, origin: NearbyStop) {
  const { store, schedule } = state;
  const originIndex = store.stopIndex(origin.stop.provider, origin.stop.id);
  const departures = originIndex < 0 ? noDepartures : schedule.stopDepartures(originIndex);
  const low = schedule.firstFrom(departures, state.startSeconds + origin.walkSeconds);
  for (let k = low; k < departures.length; k++) {
    const boardRow = entryRow(departures[k]),
      offset = entryOffset(departures[k]),
      boardDeparture = departureAt(store, boardRow, offset);
    if (boardDeparture > state.deadline) {
      break;
    }
    if (!restricted(store.rowPickup(boardRow))) {
      boardRide(state, origin, boardRow, offset, boardDeparture);
    }
  }
}

/** Direct and one-transfer journeys from every origin stop, keyed by the arrival store stop. */
export function searchJourneys(
  store: TimetableStore,
  schedule: Schedule,
  input: SearchInput,
  origins: NearbyStop[],
) {
  const state: SearchState = {
    ...input,
    store,
    schedule,
    walkTransfer: input.minimumTransfer * 60,
    direct: new Map(),
    transfers: new Map(),
    nearby: new Map(),
  };
  for (const origin of origins) {
    searchOrigin(state, origin);
  }
  return { direct: state.direct, transfers: state.transfers };
}
