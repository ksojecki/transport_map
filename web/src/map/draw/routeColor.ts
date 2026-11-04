import type { CoverageResponse } from '@ksojecki/transport-heat-map-shared';
import { ROUTE_COLORS } from './routeColors';

const ROUTE_TYPE_COLORS: Record<number, string> = {
  0: ROUTE_COLORS.tram,
  3: ROUTE_COLORS.bus,
  11: ROUTE_COLORS.trolleybus,
  700: ROUTE_COLORS.bus,
  800: ROUTE_COLORS.trolleybus,
  900: ROUTE_COLORS.tram,
};

const isRailRoute = (routeType: number | null) =>
  routeType !== null &&
  (routeType === 1 ||
    routeType === 2 ||
    (routeType >= 100 && routeType <= 117) ||
    (routeType >= 400 && routeType <= 499));

export const routeColor = (routeType: number | null) =>
  (routeType === null ? undefined : ROUTE_TYPE_COLORS[routeType]) ??
  (isRailRoute(routeType) ? ROUTE_COLORS.rail : ROUTE_COLORS.unknown);

/** Extra width of the outline drawn under each route line. */
export const ROUTE_CASING_EXTRA = 3;

/** Full weight from zoom 14, thinning by 1px per zoom level down to 1px. */
export const routeLineWeight = (zoom: number) => Math.max(1, Math.min(3, zoom - 9));

/** Stop markers hide below this zoom, where they would only clutter the map. */
export const STOP_MARKER_MIN_ZOOM = 12;

/** Outer diameter of a stop marker (radius and outline) as a multiple of the route line weight. */
const STOP_TO_LINE_RATIO = 2;

/** Factor that makes a marker's outer diameter STOP_TO_LINE_RATIO times the line weight at this zoom. */
export const stopScale = (zoom: number, radius: number, outline: number) =>
  (STOP_TO_LINE_RATIO * routeLineWeight(zoom)) / (2 * radius + outline);

/** Stops served by several modes take the color of the highest: bus, trolleybus, tram. */
const MODE_RANK: Record<number, number> = {
  3: 0,
  700: 0,
  11: 1,
  800: 1,
  0: 2,
  900: 2,
};
const modeRank = (routeType: number | null) =>
  routeType === null ? -3 : (MODE_RANK[routeType] ?? (isRailRoute(routeType) ? -1 : -2));

export function stopColor(routeTypes: Iterable<number | null>) {
  const top = [...routeTypes].reduce<number | null>(
    (best, type) => (modeRank(type) > modeRank(best) ? type : best),
    null,
  );
  return routeColor(top);
}

/** Color of the last ride in a path, i.e. the line arriving at its endpoint. */
export function arrivalColor(path: CoverageResponse['destinations'][number]['path']) {
  const rides = path.flatMap((leg) => (leg.kind === 'ride' ? [leg] : []));
  return rides.length > 0 ? routeColor(rides[rides.length - 1]!.routeType) : undefined;
}

export function getStopColors(destinations: CoverageResponse['destinations']) {
  const modes = new Map<string, Set<number | null>>();
  for (const { path } of destinations) {
    for (const leg of path) {
      if (leg.kind === 'ride') {
        const routeTypes = modes.get(leg.fromStopId) ?? new Set<number | null>();
        routeTypes.add(leg.routeType);
        modes.set(leg.fromStopId, routeTypes);
      }
    }
  }
  return new Map([...modes].map(([id, routeTypes]) => [id, stopColor(routeTypes)]));
}
