/** The Pomeranian voivodeship with a margin: the area the timetable, POLREGIO stops and address extract cover. */
export const TARGET_REGION_BOUNDS = {
  south: 53.45,
  west: 16.65,
  north: 55.25,
  east: 20.2,
} as const;

/** The area users can pan over and start from: the Pomeranian voivodeship, with a small margin. */
export const MAP_BOUNDS = {
  south: 53.45,
  west: 16.65,
  north: 54.9,
  east: 19.7,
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
