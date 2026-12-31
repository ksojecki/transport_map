// Separate entry point: the boundaries are only needed on the map page.
import boundaries from './placeBoundaries.json' with { type: 'json' };
import type { PlaceBoundaries } from './placeAccess.js';

export * from './placeAccess.js';

/** Towns and gminas of the Pomeranian voivodeship, © OpenStreetMap contributors, ODbL 1.0. */
export const PLACE_BOUNDARIES: PlaceBoundaries = boundaries;
