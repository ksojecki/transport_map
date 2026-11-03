/**
 * Single source of route colours for canvas and Leaflet code, which cannot use CSS classes.
 * The same values are the `--color-route-*` tokens in `src/styles.css`; routeColors.spec.ts fails on drift.
 */
export const ROUTE_COLORS = {
  tram: '#dc2626',
  bus: '#2563eb',
  trolleybus: '#16a34a',
  rail: '#eab308',
  walk: '#7c3aed',
  unknown: '#6b7280',
  /** Dark neutral for mixed-mode stops and point markers. */
  ink: '#111827',
} as const;

export interface MarkerPalette {
  ink: string;
  outline: string;
}

/** Marker ink and outline for the light and dark basemaps. */
export const MARKER_PALETTES = {
  light: { ink: ROUTE_COLORS.ink, outline: '#fff' },
  dark: { ink: '#e6e8eb', outline: '#13161a' },
} satisfies Record<string, MarkerPalette>;
