import { assert, test } from 'vitest';
import { calculateCoverage } from './coverage.ts';
import { baseRequest, fixture, storeOf } from './fixtures.test-utils.ts';

test('keeps timetable caches isolated between stores', () => {
  const first = fixture(),
    second = fixture();
  try {
    first.addProvider('one');
    first.addStop('one', 'one:start', 54.35, 18.65);
    first.addStop('one', 'one:end', 54.35, 18.651);
    first.addTrip('one', 'one:trip', 'one:weekday', [
      ['one:start', '08:05:00', '08:05:00'],
      ['one:end', '08:10:00', '08:10:00'],
    ]);
    second.addProvider('two');
    second.addStop('two', 'two:start', 54.35, 18.65);
    second.addStop('two', 'two:end', 54.35, 18.651);
    second.addTrip('two', 'two:trip', 'two:weekday', [
      ['two:start', '08:05:00', '08:05:00'],
      ['two:end', '08:10:00', '08:10:00'],
    ]);
    assert.equal(
      calculateCoverage(storeOf(first.db), baseRequest).destinations[0].stop.provider,
      'one',
    );
    assert.equal(
      calculateCoverage(storeOf(second.db), baseRequest).destinations[0].stop.provider,
      'two',
    );
  } finally {
    first.db.close();
    second.db.close();
  }
});

test('rebuilds windowed timetables for overnight rides and cross-provider paths', () => {
  const { db, addProvider, addStop, addTrip } = fixture();
  try {
    addProvider('alpha');
    addProvider('beta');
    addProvider('night', 'night:sunday', '0000001');
    addStop('alpha', 'alpha:start', 54.35, 18.65);
    addStop('alpha', 'alpha:shared', 54.35, 18.651);
    addStop('beta', 'beta:shared', 54.35, 18.6511);
    addStop('beta', 'beta:end', 54.35, 18.652);
    addStop('night', 'night:start', 54.35, 18.65);
    addStop('night', 'night:end', 54.351, 18.65);
    addTrip('alpha', 'alpha:one', 'alpha:weekday', [
      ['alpha:start', '08:02:00', '08:02:00'],
      ['alpha:shared', '08:05:00', '08:05:00'],
    ]);
    addTrip('beta', 'beta:two', 'beta:weekday', [
      ['beta:shared', '08:06:00', '08:06:00'],
      ['beta:end', '08:10:00', '08:10:00'],
    ]);
    addTrip('night', 'night:trip', 'night:sunday', [
      ['night:start', '24:05:00', '24:05:00'],
      ['night:end', '24:15:00', '24:15:00'],
    ]);

    const shortWindow = calculateCoverage(storeOf(db), { ...baseRequest, journeyLimit: 4 });
    assert.equal(
      shortWindow.destinations.some((item) => item.stop.id === 'beta:end'),
      false,
    );
    const transfer = calculateCoverage(storeOf(db), baseRequest).destinations.find(
      (item) => item.stop.id === 'beta:end',
    );
    assert.ok(transfer);
    assert.equal(transfer.journey.kind, 'transfer');
    assert.deepEqual(
      transfer.path.filter((segment) => segment.kind === 'ride').map((segment) => segment.provider),
      ['alpha', 'beta'],
    );

    const overnight = calculateCoverage(storeOf(db), { ...baseRequest, time: '00:00' });
    const nightEnd = overnight.destinations.find((item) => item.stop.id === 'night:end');
    assert.ok(nightEnd);
    assert.deepEqual(
      nightEnd.path.map((segment) => [segment.fromStopId, segment.toStopId]),
      [['night:start', 'night:end']],
    );
  } finally {
    db.close();
  }
});

test('keeps active out-of-window stops in origin counts', () => {
  const { db, addProvider, addStop, addTrip } = fixture();
  try {
    addProvider('p');
    addStop('p', 'p:origin', baseRequest.latitude, baseRequest.longitude);
    addStop('p', 'p:end', 54.351, 18.65);
    addTrip('p', 'p:later', 'p:weekday', [
      ['p:origin', '09:00:00', '09:00:00'],
      ['p:end', '09:10:00', '09:10:00'],
    ]);

    const result = calculateCoverage(storeOf(db), baseRequest);
    assert.equal(result.status, 'ok');
    assert.equal(result.counts.origins, 1);
    assert.deepEqual(
      result.originStops.map((stop) => stop.id),
      ['p:origin'],
    );
    assert.equal(result.destinations.length, 0);
  } finally {
    db.close();
  }
});

test('includes the walk from the origin in the isochrones', () => {
  const { db, addProvider, addStop, addTrip } = fixture();
  try {
    addProvider('p');
    addStop('p', 'p:near', 54.35, 18.651);
    addStop('p', 'p:far', 54.35, 18.7);
    addTrip('p', 'p:trip', 'p:weekday', [
      ['p:near', '08:02:00', '08:02:00'],
      ['p:far', '08:10:00', '08:10:00'],
    ]);
    const result = calculateCoverage(storeOf(db), { ...baseRequest, walkMinutes: 10 });
    const ten = result.contours.find((contour) => contour.minutes === 10);
    assert.ok(ten);
    const west = Math.min(...ten.lines.flat().map((point) => point.longitude));
    assert.isBelow(west, baseRequest.longitude - 0.0075);
  } finally {
    db.close();
  }
});
