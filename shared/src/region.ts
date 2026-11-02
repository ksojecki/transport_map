/** Roughly 100 km around Gdańsk, the reach of the train network the planner covers. */
export const TARGET_REGION_BOUNDS = {
  south: 53.45,
  west: 17.1,
  north: 55.25,
  east: 20.2,
} as const;

/** Same-origin URL of the self-hosted vector basemap (PMTiles, read with HTTP Range requests). */
export const BASEMAP_URL = '/api/basemap/basemap.pmtiles';

/** The basemap has no data beyond this zoom; the client overzooms past it. */
export const BASEMAP_MAX_DATA_ZOOM = 14;
