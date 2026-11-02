import { describe, expect, it } from 'vitest';
import { createStopReach, tilePointToLatLon } from './stop-reach.ts';

describe('createStopReach', () => {
  const reach = createStopReach([[54.35, 18.65]]);

  it('accepts a point within 2 km of a stop', () => {
    expect(reach(54.355, 18.655)).toBe(true);
  });

  it('rejects a point farther than 2 km, including across a grid cell edge', () => {
    expect(reach(54.4, 18.65)).toBe(false);
    expect(reach(54.35, 18.7)).toBe(false);
  });
});

describe('tilePointToLatLon', () => {
  it('maps the corners and centre of the zoom-0 tile', () => {
    expect(tilePointToLatLon(0, 0, 0, 0, 0).lon).toBeCloseTo(-180);
    expect(tilePointToLatLon(0, 0, 0, 1, 1).lon).toBeCloseTo(180);
    expect(tilePointToLatLon(0, 0, 0, 0.5, 0.5).lat).toBeCloseTo(0);
    expect(tilePointToLatLon(0, 0, 0, 0, 0).lat).toBeCloseTo(85.0511, 3);
  });
});
