import { describe, expect, it } from 'vitest';
import { accessFor } from './accessMetric.ts';

const district = (name: string, latitude: number, longitude: number) => ({
  name,
  city: 'Gdańsk',
  latitude,
  longitude,
});

describe('accessFor', () => {
  it('measures one circle as pi r² and counts districts inside it', () => {
    const center = { latitude: 54.45, longitude: 18.6 };
    const result = accessFor(
      {
        originWalk: { center, radiusMeters: 0 },
        destinations: [{ stop: center, circle: { radiusMeters: 1000 } }],
      },
      [district('in', 54.452, 18.6), district('out', 54.5, 18.6)],
    );
    expect(result.areaKm2).toBeCloseTo(Math.PI, 1);
    expect(result.districtsReached).toBe(1);
  });

  it('ignores circle parts outside the Tricity box', () => {
    const far = { latitude: 55.5, longitude: 18.6 };
    const result = accessFor(
      {
        originWalk: { center: far, radiusMeters: 500 },
        destinations: [{ stop: far, circle: { radiusMeters: 500 } }],
      },
      [],
    );
    expect(result.areaKm2).toBe(0);
  });
});
