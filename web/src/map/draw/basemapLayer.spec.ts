import { describe, expect, it } from 'vitest';
import { BASEMAP_URL } from '@ksojecki/transport-heat-map-shared';
import { basemapLayerOptions } from './basemapLayer';

describe('basemap layer', () => {
  const options = basemapLayerOptions({ maxZoom: 15, dark: false });

  it('reads the same-origin PMTiles file and never an OpenStreetMap tile host', () => {
    expect(options.url).toBe(BASEMAP_URL);
    expect(JSON.stringify(options)).not.toContain('tile.openstreetmap.org');
  });

  it('overzooms past the archive data zoom up to the map maximum', () => {
    expect(options.maxDataZoom).toBe(13);
    expect(options.maxZoom).toBe(15);
  });

  it('uses the grayscale flavor', () => {
    expect(options.flavor).toBe('grayscale');
  });

  it('uses the dark flavor for the dark theme', () => {
    expect(basemapLayerOptions({ maxZoom: 15, dark: true }).flavor).toBe('dark');
  });
});
