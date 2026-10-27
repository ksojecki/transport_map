import { assert, test } from 'vitest';
import {
  CoverageResponseSchema,
  deriveCoverageAtJourneyLimit,
} from '@ksojecki/transport-heat-map-shared';
import { calculateCoverage } from './routing.ts';
import { baseRequest, fixture, storeOf } from './test-fixtures.test-utils.ts';

test('hides a nearby transfer destination reachable on foot from the first leg', () => {
  const { db, addProvider, addStop, addTrip } = fixture();
  const request = { ...baseRequest, walkMinutes: 1 };
  try {
    addProvider('p');
    addStop('p', 'p:start', 54.35, 18.65);
    addStop('p', 'p:alight', 54.35, 18.652);
    addStop('p', 'p:near', 54.3503, 18.652);
    addStop('p', 'p:far', 54.35, 18.654);
    addTrip('p', 'p:first', 'p:weekday', [
      ['p:start', '08:05:00', '08:05:00'],
      ['p:alight', '08:10:00', '08:10:00'],
    ]);
    addTrip('p', 'p:second', 'p:weekday', [
      ['p:alight', '08:12:00', '08:12:00'],
      ['p:near', '08:20:00', '08:20:00'],
      ['p:far', '08:23:00', '08:23:00'],
    ]);
    const hidden = calculateCoverage(storeOf(db), request);
    assert.equal(
      hidden.destinations.some((item) => item.stop.id === 'p:near'),
      false,
    );
    assert.equal(
      hidden.destinations.some((item) => item.stop.id === 'p:far'),
      true,
    );
    assert.ok(
      hidden.contourSources.some(
        ({ point }) => point.latitude === 54.3503 && point.longitude === 18.652,
      ),
    );
    assert.deepEqual(
      deriveCoverageAtJourneyLimit(CoverageResponseSchema.parse(hidden), 10, request.walkMinutes),
      calculateCoverage(storeOf(db), { ...request, journeyLimit: 10 }),
    );

    const baseline = fixture();
    baseline.addProvider('p');
    baseline.addStop('p', 'p:start', 54.35, 18.65);
    baseline.addStop('p', 'p:alight', 54.35, 18.652);
    baseline.addStop('p', 'p:near', 54.3503, 18.652);
    baseline.addStop('p', 'p:far', 54.35, 18.654);
    baseline.addTrip('p', 'p:first', 'p:weekday', [
      ['p:start', '08:05:00', '08:05:00'],
      ['p:alight', '08:10:00', '08:10:00'],
    ]);
    baseline.addTrip('p', 'p:second', 'p:weekday', [
      ['p:alight', '08:12:00', '08:12:00'],
      ['p:near', '08:20:00', '08:20:00'],
      ['p:far', '08:23:00', '08:23:00'],
    ]);
    baseline.addTrip('p', 'p:direct', 'p:weekday', [
      ['p:start', '08:05:00', '08:05:00'],
      ['p:near', '08:20:00', '08:20:00'],
    ]);
    try {
      const directEquivalent = calculateCoverage(storeOf(baseline.db), request);
      assert.ok(hidden.contours.some((contour) => contour.lines.length > 0));
      assert.ok(directEquivalent.contours.some((contour) => contour.lines.length > 0));
      assert.deepEqual(hidden.contours, directEquivalent.contours);
    } finally {
      baseline.db.close();
    }
  } finally {
    db.close();
  }
});

test('keeps transfer destinations over 50 meters away or faster than walking', () => {
  const { db, addProvider, addStop, addTrip } = fixture();
  try {
    addProvider('p');
    addStop('p', 'p:start', 54.35, 18.65);
    addStop('p', 'p:alight', 54.35, 18.652);
    addStop('p', 'p:far', 54.3506, 18.652);
    addStop('p', 'p:fast', 54.3503, 18.652);
    addTrip('p', 'p:first', 'p:weekday', [
      ['p:start', '08:05:00', '08:05:00'],
      ['p:alight', '08:10:00', '08:10:00'],
    ]);
    addTrip('p', 'p:second', 'p:weekday', [
      ['p:alight', '08:10:00', '08:10:00'],
      ['p:fast', '08:10:20', '08:10:20'],
    ]);
    addTrip('p', 'p:third', 'p:weekday', [
      ['p:alight', '08:12:00', '08:12:00'],
      ['p:far', '08:20:00', '08:20:00'],
    ]);
    const result = calculateCoverage(storeOf(db), baseRequest);
    assert.equal(
      result.destinations.some((item) => item.stop.id === 'p:fast'),
      true,
    );
    assert.equal(
      result.destinations.some((item) => item.stop.id === 'p:far'),
      true,
    );
  } finally {
    db.close();
  }
});

test('does not hide a destination near a first-leg stop without drop-off', () => {
  const { db, addProvider, addStop, addTrip } = fixture();
  try {
    addProvider('p');
    addStop('p', 'p:start', 54.35, 18.65);
    addStop('p', 'p:no-drop', 54.35, 18.652);
    addStop('p', 'p:alight', 54.35, 18.654);
    addStop('p', 'p:near', 54.3503, 18.6523);
    addTrip('p', 'p:first', 'p:weekday', [
      ['p:start', '08:05:00', '08:05:00'],
      ['p:no-drop', '08:08:00', '08:08:00'],
      ['p:alight', '08:19:00', '08:19:00'],
    ]);
    db.prepare("UPDATE stop_times SET drop_off_type='1' WHERE stop_id='p:no-drop'").run();
    addTrip('p', 'p:second', 'p:weekday', [
      ['p:alight', '08:20:00', '08:20:00'],
      ['p:near', '08:24:30', '08:24:30'],
    ]);
    const result = calculateCoverage(storeOf(db), baseRequest);
    assert.equal(
      result.destinations.some((item) => item.stop.id === 'p:near'),
      true,
    );
  } finally {
    db.close();
  }
});
