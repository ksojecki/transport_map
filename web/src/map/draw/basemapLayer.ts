import L from 'leaflet';
import { leafletLayer } from 'protomaps-leaflet';
import {
  BASEMAP_MAX_DATA_ZOOM,
  BASEMAP_URL,
  BASEMAP_URL_META_NAME,
} from '@ksojecki/transport-heat-map-shared';

/** Reads the server-injected versioned basemap URL from `<meta name="basemap-url">`, falling back to `BASEMAP_URL` in dev and tests. */
export function resolveBasemapUrl(doc: Document | undefined = globalThis.document): string {
  const content = doc
    ?.querySelector<HTMLMetaElement>(`meta[name="${BASEMAP_URL_META_NAME}"]`)
    ?.getAttribute('content')
    ?.trim();
  return content && content.startsWith('/') ? content : BASEMAP_URL;
}

/** `grayscale` is the muted Protomaps flavor that matches the former grayscale raster look; `dark` follows the dark theme. */
export function basemapLayerOptions(options: { maxZoom: number; dark: boolean; url?: string }) {
  return {
    flavor: options.dark ? 'dark' : 'grayscale',
    lang: 'en',
    maxDataZoom: BASEMAP_MAX_DATA_ZOOM,
    maxZoom: options.maxZoom,
    url: options.url ?? resolveBasemapUrl(),
  };
}

export function createBasemapLayer(options: { maxZoom: number; dark: boolean }) {
  // protomaps-leaflet reads the global `L`, which the ES build of Leaflet does not set.
  (globalThis as { L?: typeof L }).L ??= L;
  return leafletLayer(basemapLayerOptions(options));
}
