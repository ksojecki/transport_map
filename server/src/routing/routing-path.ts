import type { TimetableStore } from './timetable-store-load.ts';
import { stopObject, type Stop } from './routing-stops.ts';
import type { Leg } from './routing-types.ts';

function transferWalk(walkFrom: Stop, board: number, store: TimetableStore) {
  const boardStop = stopObject(store, store.rowStop(board));
  return {
    kind: 'transfer_walk',
    fromStopId: walkFrom.id,
    toStopId: boardStop.id,
    from: { latitude: walkFrom.latitude, longitude: walkFrom.longitude },
    to: { latitude: boardStop.latitude, longitude: boardStop.longitude },
  };
}

function rides(leg: Leg, store: TimetableStore) {
  const path: Array<Record<string, unknown>> = [];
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
  return path;
}

export function routePath(legs: Leg[], store: TimetableStore) {
  const path: Array<Record<string, unknown>> = [];
  for (const leg of legs) {
    if (leg.walkFrom) {
      path.push(transferWalk(leg.walkFrom, leg.board, store));
    }
    path.push(...rides(leg, store));
  }
  return path;
}
