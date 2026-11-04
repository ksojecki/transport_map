import { STOP_MARKER_MIN_ZOOM } from './routeColor';

/** `auto` hides route lines and stops when zoomed out; `show` and `hide` override that rule. */
export type RouteLinesMode = 'auto' | 'show' | 'hide';

export const ROUTE_LINES_MODES: readonly RouteLinesMode[] = ['auto', 'show', 'hide'];

/** Below this zoom the lines are too dense to read, so `auto` hides them. */
export const ROUTE_LINES_MIN_ZOOM = 11;

/** Panes holding the route lines, their outlines and the walking lines. */
export const ROUTE_LINE_PANES = ['routeCasingPane', 'routesPane'] as const;

/** Panes holding the stop markers and their rings. */
export const STOP_PANES = ['stopCasingPane', 'stopPointsPane'] as const;

export function routeLinesVisible(mode: RouteLinesMode, zoom: number) {
  return mode === 'show' || (mode === 'auto' && zoom >= ROUTE_LINES_MIN_ZOOM);
}

export function stopsVisible(mode: RouteLinesMode, zoom: number) {
  return mode === 'show' || (mode === 'auto' && zoom >= STOP_MARKER_MIN_ZOOM);
}
