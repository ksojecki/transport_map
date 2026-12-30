import { describe, expect, it } from 'vitest';
import { calculateCoverage } from './coverage.ts';
import { baseRequest, fixture, storeOf } from './fixtures.test-utils.ts';

describe('walk radii in metres', () => {
  it('sizes destination circles by walk seconds left after the ride, at 1.2 m/s', () => {
    const { db, addProvider, addStop, addTrip } = fixture();
    try {
      addProvider('alpha');
      addStop('alpha', 'alpha:start', 54.35, 18.65);
      addStop('alpha', 'alpha:end', 54.36, 18.65);
      addTrip('alpha', 'alpha:one', 'alpha:weekday', [
        ['alpha:start', '08:02:00', '08:02:00'],
        ['alpha:end', '08:12:00', '08:12:00'],
      ]);
      const result = calculateCoverage(storeOf(db), {
        ...baseRequest,
        journeyLimit: 30,
        walkMinutes: 5,
      });
      // Ride ends 10 min after start, 20 min remain; walk cap is 300 s -> 360 m.
      expect(result.destinations[0]?.circle.radiusMeters).toBe(360);
      expect(result.originWalk.radiusMeters).toBe(360);
    } finally {
      db.close();
    }
  });

  it('keeps walk-only contours when no transit is reachable', () => {
    const { db, addProvider, addStop } = fixture();
    try {
      addProvider('alpha');
      addStop('alpha', 'alpha:far', 55.5, 18.65);
      const result = calculateCoverage(storeOf(db), {
        ...baseRequest,
        journeyLimit: 30,
        walkMinutes: 5,
      });
      expect(result.destinations).toEqual([]);
      expect(result.originWalk.radiusMeters).toBe(360);
      expect(result.contours.length).toBeGreaterThan(0);
    } finally {
      db.close();
    }
  });
});
