import L from 'leaflet';
import { leafletLayer } from 'protomaps-leaflet';
import { BASEMAP_MAX_DATA_ZOOM, BASEMAP_URL } from '@ksojecki/transport-heat-map-shared';

/** `grayscale` is the muted Protomaps flavor that matches the former grayscale raster look. */
export function basemapLayerOptions(options: { maxZoom: number }) {
  return {
    flavor: 'grayscale',
    lang: 'en',
    maxDataZoom: BASEMAP_MAX_DATA_ZOOM,
    maxZoom: options.maxZoom,
    url: BASEMAP_URL,
  };
}

export function createBasemapLayer(options: { maxZoom: number }) {
  // protomaps-leaflet reads the global `L`, which the ES build of Leaflet does not set.
  (globalThis as { L?: typeof L }).L ??= L;
  return leafletLayer(basemapLayerOptions(options));
}
