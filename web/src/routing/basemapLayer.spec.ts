import { describe, expect, it } from 'vitest';
import { BASEMAP_URL } from '@ksojecki/transport-heat-map-shared';
import { basemapLayerOptions } from './basemapLayer';

describe('basemap layer', () => {
  const options = basemapLayerOptions({ attribution: '© OpenStreetMap contributors', maxZoom: 15 });

  it('reads the same-origin PMTiles file and never an OpenStreetMap tile host', () => {
    expect(options.url).toBe(BASEMAP_URL);
    expect(JSON.stringify(options)).not.toContain('tile.openstreetmap.org');
  });

  it('overzooms past the archive data zoom up to the map maximum', () => {
    expect(options.maxDataZoom).toBe(14);
    expect(options.maxZoom).toBe(15);
  });

  it('credits OpenStreetMap contributors and Protomaps', () => {
    expect(options.attribution).toContain('https://www.openstreetmap.org/copyright');
    expect(options.attribution).toContain('© OpenStreetMap contributors');
    expect(options.attribution).toContain('Protomaps');
  });
});
