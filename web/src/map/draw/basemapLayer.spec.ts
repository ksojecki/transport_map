import { afterEach, describe, expect, it } from 'vitest';
import { BASEMAP_URL, BASEMAP_URL_META_NAME } from '@ksojecki/transport-heat-map-shared';
import { basemapLayerOptions, resolveBasemapUrl } from './basemapLayer';

afterEach(() => {
  document.head.querySelector(`meta[name="${BASEMAP_URL_META_NAME}"]`)?.remove();
});

describe('basemap layer', () => {
  it('reads the same-origin PMTiles file and never an OpenStreetMap tile host', () => {
    const options = basemapLayerOptions({ maxZoom: 15, dark: false });
    expect(options.url).toBe(BASEMAP_URL);
    expect(JSON.stringify(options)).not.toContain('tile.openstreetmap.org');
  });

  it('prefers the server-injected versioned basemap URL from the meta tag', () => {
    const meta = document.createElement('meta');
    meta.name = BASEMAP_URL_META_NAME;
    meta.content = '/api/basemap/basemap.abcdef012345.pmtiles';
    document.head.append(meta);

    expect(resolveBasemapUrl()).toBe('/api/basemap/basemap.abcdef012345.pmtiles');
    expect(basemapLayerOptions({ maxZoom: 15, dark: false }).url).toBe(
      '/api/basemap/basemap.abcdef012345.pmtiles',
    );
  });

  it('ignores non-relative meta URLs and falls back to the same-origin default', () => {
    const meta = document.createElement('meta');
    meta.name = BASEMAP_URL_META_NAME;
    meta.content = 'https://evil.example/basemap.pmtiles';
    document.head.append(meta);

    expect(resolveBasemapUrl()).toBe(BASEMAP_URL);
  });

  it('overzooms past the archive data zoom up to the map maximum', () => {
    const options = basemapLayerOptions({ maxZoom: 15, dark: false });
    expect(options.maxDataZoom).toBe(13);
    expect(options.maxZoom).toBe(15);
  });

  it('uses the grayscale flavor', () => {
    expect(basemapLayerOptions({ maxZoom: 15, dark: false }).flavor).toBe('grayscale');
  });

  it('uses the dark flavor for the dark theme', () => {
    expect(basemapLayerOptions({ maxZoom: 15, dark: true }).flavor).toBe('dark');
  });
});
