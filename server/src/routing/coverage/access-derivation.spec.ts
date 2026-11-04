import {
  accessFor,
  deriveCoverageAtJourneyLimit,
  type CoverageResponse,
} from '@ksojecki/transport-heat-map-shared';
import { assert, test } from 'vitest';
import { calculateCoverage } from './coverage.ts';
import { baseRequest, fixture, storeOf } from './fixtures.test-utils.ts';

// Deriving a smaller limit from a larger-limit run must give the same access as running that limit.
test('derived journey limits match runs at that limit', () => {
  const { db, addProvider, addStop, addTrip } = fixture();
  try {
    addProvider('alpha');
    addStop('alpha', 'alpha:start', 54.35, 18.65);
    addStop('alpha', 'alpha:near', 54.36, 18.65);
    addStop('alpha', 'alpha:mid', 54.38, 18.65);
    addStop('alpha', 'alpha:far', 54.4, 18.65);
    addTrip('alpha', 'alpha:quick', 'alpha:weekday', [
      ['alpha:start', '08:02:00', '08:02:00'],
      ['alpha:near', '08:08:00', '08:08:00'],
      ['alpha:mid', '08:20:00', '08:20:00'],
    ]);
    addTrip('alpha', 'alpha:slow', 'alpha:weekday', [
      ['alpha:start', '08:05:00', '08:05:00'],
      ['alpha:far', '09:00:00', '09:00:00'],
    ]);
    const store = storeOf(db);
    const districts = [
      { name: 'mid', city: 'Gdańsk', latitude: 54.38, longitude: 18.65 },
      { name: 'far', city: 'Gdańsk', latitude: 54.4, longitude: 18.65 },
    ];
    const walkMinutes = 5;
    // Cast: calculateCoverage infers status as string; see generate-access-metrics.ts.
    const widest = calculateCoverage(store, {
      ...baseRequest,
      journeyLimit: 90,
      walkMinutes,
    }) as CoverageResponse;
    for (const journeyLimit of [30, 60]) {
      const derived = deriveCoverageAtJourneyLimit(widest, journeyLimit, walkMinutes);
      const direct = calculateCoverage(store, { ...baseRequest, journeyLimit, walkMinutes });
      assert.isAbove(accessFor(direct, walkMinutes, districts).areaKm2, 0);
      assert.deepEqual(
        accessFor(derived, walkMinutes, districts),
        accessFor(direct, walkMinutes, districts),
        `limit ${journeyLimit}`,
      );
    }
  } finally {
    db.close();
  }
});
