import L from 'leaflet';
import { leafletLayer } from 'protomaps-leaflet';
import { BASEMAP_MAX_DATA_ZOOM, BASEMAP_URL } from '@ksojecki/transport-heat-map-shared';

const OSM_COPYRIGHT_URL = 'https://www.openstreetmap.org/copyright';
const PROTOMAPS_URL = 'https://protomaps.com';

/** `grayscale` is the muted Protomaps flavor that matches the former grayscale raster look. */
export function basemapLayerOptions(options: { attribution: string; maxZoom: number }) {
  return {
    attribution: `<a href="${OSM_COPYRIGHT_URL}" target="_blank" rel="noreferrer">${options.attribution}</a> · <a href="${PROTOMAPS_URL}" target="_blank" rel="noreferrer">Protomaps</a>`,
    flavor: 'grayscale',
    lang: 'en',
    maxDataZoom: BASEMAP_MAX_DATA_ZOOM,
    maxZoom: options.maxZoom,
    url: BASEMAP_URL,
  };
}

export function createBasemapLayer(options: { attribution: string; maxZoom: number }) {
  // protomaps-leaflet reads the global `L`, which the ES build of Leaflet does not set.
  (globalThis as { L?: typeof L }).L ??= L;
  return leafletLayer(basemapLayerOptions(options));
}
