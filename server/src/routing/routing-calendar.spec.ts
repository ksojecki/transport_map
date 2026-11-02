import { assert, test } from 'vitest';
import { calculateCoverage, getTravelAvailability } from './routing.ts';
import { baseRequest, fixture, storeOf } from './test-fixtures.test-utils.ts';

test('uses weekday calendar, date additions/removals, and previous-day overnight service', () => {
  const { db, addProvider, addStop, addTrip } = fixture();
  try {
    addProvider('p', 'p:weekday');
    db.prepare('INSERT INTO calendar VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(
      'p',
      'p:sunday',
      '0',
      '0',
      '0',
      '0',
      '0',
      '0',
      '1',
      '20261001',
      '20261031',
    );
    db.prepare('INSERT INTO calendar VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(
      'p',
      'p:added',
      '0',
      '0',
      '0',
      '0',
      '0',
      '0',
      '0',
      '20261001',
      '20261031',
    );
    db.prepare('INSERT INTO calendar_dates VALUES (?,?,?,?)').run(
      'p',
      'p:weekday',
      '20261026',
      '2',
    );
    db.prepare('INSERT INTO calendar_dates VALUES (?,?,?,?)').run('p', 'p:added', '20261026', '1');
    addStop('p', 'p:start', 54.35, 18.65);
    addStop('p', 'p:removed', 54.35, 18.651);
    addStop('p', 'p:added-stop', 54.35, 18.652);
    addStop('p', 'p:overnight', 54.35, 18.653);
    addTrip('p', 'p:removed-trip', 'p:weekday', [
      ['p:start', '08:05:00', '08:05:00'],
      ['p:removed', '08:10:00', '08:10:00'],
    ]);
    addTrip('p', 'p:added-trip', 'p:added', [
      ['p:start', '08:15:00', '08:15:00'],
      ['p:added-stop', '08:20:00', '08:20:00'],
    ]);
    addTrip('p', 'p:night-trip', 'p:sunday', [
      ['p:start', '24:05:00', '24:05:00'],
      ['p:overnight', '24:15:00', '24:15:00'],
    ]);
    const result = calculateCoverage(storeOf(db), baseRequest);
    assert.equal(result.status, 'ok');
    assert.equal(
      result.destinations.some((item) => item.stop.id === 'p:added-stop'),
      true,
    );
    assert.equal(
      result.destinations.some((item) => item.stop.id === 'p:removed'),
      false,
    );
    const overnight = calculateCoverage(storeOf(db), { ...baseRequest, time: '00:00' });
    assert.equal(
      overnight.destinations.some((item) => item.stop.id === 'p:overnight'),
      true,
    );
  } finally {
    db.close();
  }
});

test('availability ends on the last weekday with service after date removals', () => {
  const { db, addProvider, addStop, addTrip } = fixture();
  try {
    addProvider('p');
    addStop('p', 'p:start', 54.35, 18.65);
    addStop('p', 'p:end', 54.351, 18.651);
    addTrip('p', 'p:trip', 'p:weekday', [
      ['p:start', '08:00:00', '08:00:00'],
      ['p:end', '08:10:00', '08:10:00'],
    ]);
    db.prepare('INSERT INTO calendar_dates VALUES (?,?,?,?)').run(
      'p',
      'p:weekday',
      '20261030',
      '2',
    );
    assert.deepEqual(getTravelAvailability(storeOf(db)), {
      start: '2026-10-01',
      end: '2026-10-29',
    });
  } finally {
    db.close();
  }
});

test('includes rail by default and excludes standard, subway, and extended rail routes when disabled', () => {
  const { db, addProvider, addStop, addTrip } = fixture();
  try {
    for (const [provider, routeType] of [
      ['rail', 2],
      ['subway', 1],
      ['commuter-rail', 109],
      ['intercity-rail', 150],
      ['urban-rail', 400],
      ['bus', 3],
    ] as const) {
      addProvider(provider);
      addStop(provider, `${provider}:start`, 54.35, 18.65);
      addStop(provider, `${provider}:end`, 54.351, 18.65);
      addTrip(provider, `${provider}:trip`, `${provider}:weekday`, [
        [`${provider}:start`, '08:05:00', '08:05:00'],
        [`${provider}:end`, '08:10:00', '08:10:00'],
      ]);
      db.prepare('UPDATE routes SET route_type=? WHERE provider=?').run(routeType, provider);
    }

    const result = calculateCoverage(storeOf(db), baseRequest);
    assert.deepEqual(result.destinations.map(({ stop }) => stop.provider).toSorted(), [
      'bus',
      'commuter-rail',
      'intercity-rail',
      'rail',
      'subway',
      'urban-rail',
    ]);
    const withoutRail = calculateCoverage(storeOf(db), { ...baseRequest, includeRail: false });
    db.prepare('UPDATE calendar SET start_date=?,end_date=? WHERE provider=?').run(
      '20261101',
      '20261130',
      'intercity-rail',
    );
    assert.deepEqual(getTravelAvailability(storeOf(db), false), {
      start: '2026-10-01',
      end: '2026-10-30',
    });
    assert.deepEqual(getTravelAvailability(storeOf(db), true), {
      start: '2026-10-01',
      end: '2026-11-30',
    });
    assert.deepEqual(
      withoutRail.originStops.map(({ provider }) => provider),
      ['bus'],
    );
    assert.deepEqual(
      withoutRail.coverage.providers.map(({ provider }) => provider),
      ['bus'],
    );
  } finally {
    db.close();
  }
});
