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
  /** Share of ink mixed into contour edges (0 keeps the band colour). */
  edgeInk: number;
}

/** Marker ink and outline for the light and dark basemaps. */
export const MARKER_PALETTES = {
  light: { ink: ROUTE_COLORS.ink, outline: '#fff', edgeInk: 0.45 },
  dark: { ink: '#e6e8eb', outline: '#13161a', edgeInk: 0 },
} satisfies Record<string, MarkerPalette>;

function mixHex(fromHex: string, toHex: string, share: number) {
  const channels = [1, 3, 5].map((start) => {
    const fromChannel = parseInt(fromHex.slice(start, start + 2), 16);
    const toChannel = parseInt(toHex.slice(start, start + 2), 16);
    return Math.round(fromChannel + (toChannel - fromChannel) * share)
      .toString(16)
      .padStart(2, '0');
  });
  return `#${channels.join('')}`;
}

/** Light basemaps shade colours toward ink for contrast; the dark palette returns the colour unchanged. */
export function edgeColor(color: string, palette: MarkerPalette): string {
  return mixHex(color, palette.ink, palette.edgeInk);
}
