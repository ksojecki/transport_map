import { describe, expect, it } from 'vitest';
import { deriveCoverageAtJourneyLimit, type CoverageResponse } from './coverage.dto.js';

const center = { latitude: 54.35, longitude: 18.65 };
const stop = { id: 'a', provider: 'p', name: 'A', latitude: 54.36, longitude: 18.65 };

const response = (destinations: CoverageResponse['destinations']): CoverageResponse => ({
  status: 'ok',
  date: '2026-10-26',
  time: '08:00',
  coverage: { start: null, end: null, providers: [] },
  counts: { direct: 0, transfers: 0, origins: 0 },
  originWalk: { center, radiusMeters: 360 },
  originStops: [],
  destinations,
  contourSources: [],
  contours: [],
});

const destination = {
  stop,
  journey: {
    kind: 'direct' as const,
    departure: 0,
    arrival: 600,
    durationSeconds: 600,
    walkSeconds: 0,
    waitSeconds: 0,
    transferWaitSeconds: 0,
  },
  circle: { radiusMeters: 0 },
  path: [],
  transferStops: [],
};

describe('deriveCoverageAtJourneyLimit', () => {
  it('caps the destination circle by walk seconds, converted to metres at 1.2 m/s', () => {
    // 30 min limit, 10 min ride: 1200 s remain, walk cap 300 s -> 360 m.
    const derived = deriveCoverageAtJourneyLimit(response([destination]), 30, 5);
    expect(derived.destinations[0]?.circle.radiusMeters).toBe(360);
  });

  it('sets the origin circle to walk minutes at 1.2 m/s, never past the journey limit', () => {
    expect(deriveCoverageAtJourneyLimit(response([]), 30, 5).originWalk.radiusMeters).toBe(360);
    expect(deriveCoverageAtJourneyLimit(response([]), 3, 5).originWalk.radiusMeters).toBe(216);
  });

  it('keeps walk-only contours when there are no transit destinations', () => {
    const derived = deriveCoverageAtJourneyLimit(response([]), 30, 5);
    expect(derived.destinations).toEqual([]);
    expect(derived.contours.length).toBeGreaterThan(0);
  });
});
