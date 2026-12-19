/** Roughly 100 km around Gdańsk, the reach of the train network the planner covers. */
export const TARGET_REGION_BOUNDS = {
  south: 53.45,
  west: 17.1,
  north: 55.25,
  east: 20.2,
} as const;

/** The area users can pan over and start from: Pelplin on the south edge, Lębork west, Elbląg east. */
export const MAP_BOUNDS = {
  south: 53.92,
  west: 17.72,
  north: 54.85,
  east: 19.43,
} as const;

/** Same-origin URL of the self-hosted vector basemap (PMTiles, read with HTTP Range requests). */
export const BASEMAP_URL = '/api/basemap/basemap.pmtiles';

/** `<meta>` name the server injects into `index.html` with the content-hashed basemap URL. */
export const BASEMAP_URL_META_NAME = 'basemap-url';

/** The basemap has no data beyond this zoom; the client overzooms past it. */
export const BASEMAP_MAX_DATA_ZOOM = 13;

/** The most zoomed-out level the map shows. */
export const MAP_MIN_ZOOM = 10;

/**
 * The lowest data zoom the basemap holds. protomaps-leaflet draws 512 px tiles (its `levelDiff`
 * defaults to 1), so display zoom N reads data zoom N - 1.
 */
export const BASEMAP_MIN_DATA_ZOOM = MAP_MIN_ZOOM - 1;
