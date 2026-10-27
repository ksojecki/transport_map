// oxlint-disable max-lines -- Routing scenarios share the in-memory GTFS fixture.
import { assert, test } from 'vitest';
import {
  CoverageResponseSchema,
  deriveCoverageAtJourneyLimit,
} from '@ksojecki/transport-heat-map-shared';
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

test('keeps provider stop namespaces separate and permits cross-provider transfers', () => {
  const { db, addProvider, addStop, addTrip } = fixture();
  try {
    addProvider('alpha');
    addProvider('beta');
    addStop('alpha', 'alpha:start', 54.35, 18.65);
    addStop('alpha', 'alpha:shared', 54.35, 18.651);
    addStop('beta', 'beta:start', 54.35, 18.65);
    addStop('beta', 'beta:shared', 54.35, 18.6511);
    addStop('beta', 'beta:end', 54.35, 18.652);
    addTrip('alpha', 'alpha:one', 'alpha:weekday', [
      ['alpha:start', '08:02:00', '08:02:00'],
      ['alpha:shared', '08:05:00', '08:05:00'],
    ]);
    addTrip('beta', 'beta:two', 'beta:weekday', [
      ['beta:shared', '08:06:00', '08:06:00'],
      ['beta:end', '08:10:00', '08:10:00'],
    ]);
    const result = calculateCoverage(storeOf(db), baseRequest);
    const end = result.destinations.find((item) => item.stop.id === 'beta:end');
    assert.ok(end);
    assert.equal(end.journey.kind, 'transfer');
    assert.deepEqual(end.path.map((segment) => segment.provider).filter(Boolean), [
      'alpha',
      'beta',
    ]);
    assert.ok(end.path.every((segment) => segment.kind !== 'ride' || segment.routeType === 3));
    assert.equal(
      result.destinations.some(
        (item) => item.stop.id === 'alpha:start' && item.stop.provider === 'beta',
      ),
      false,
    );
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

test('keeps identical pipe-containing stop IDs separate across providers', () => {
  const { db, addProvider, addStop, addTrip } = fixture();
  try {
    addProvider('alpha');
    addProvider('beta');
    for (const provider of ['alpha', 'beta']) {
      addStop(provider, 'shared|start', 54.35, 18.65);
      addStop(provider, 'shared|end', 54.35, 18.651);
      addTrip(provider, `${provider}:trip`, `${provider}:weekday`, [
        ['shared|start', '08:05:00', '08:05:00'],
        [
          'shared|end',
          provider === 'alpha' ? '08:10:00' : '08:11:00',
          provider === 'alpha' ? '08:10:00' : '08:11:00',
        ],
      ]);
    }
    const result = calculateCoverage(storeOf(db), baseRequest);
    assert.deepEqual(
      result.destinations
        .filter((item) => item.stop.id === 'shared|end')
        .map((item) => [item.stop.provider, item.journey.arrival]),
      [
        ['alpha', 8 * 3600 + 10 * 60],
        ['beta', 8 * 3600 + 11 * 60],
      ],
    );
  } finally {
    db.close();
  }
});

test('selects the faster transfer, respects includeTransfers and journey, walk, and transfer limits', () => {
  const { db, addProvider, addStop, addTrip } = fixture();
  try {
    addProvider('p');
    addStop('p', 'p:start', 54.35, 18.65);
    addStop('p', 'p:mid', 54.35, 18.651);
    addStop('p', 'p:dest', 54.35, 18.652);
    addTrip('p', 'p:direct', 'p:weekday', [
      ['p:start', '08:10:00', '08:10:00'],
      ['p:dest', '08:30:00', '08:30:00'],
    ]);
    addTrip('p', 'p:first', 'p:weekday', [
      ['p:start', '08:05:00', '08:05:00'],
      ['p:mid', '08:10:00', '08:10:00'],
    ]);
    addTrip('p', 'p:second', 'p:weekday', [
      ['p:mid', '08:12:00', '08:12:00'],
      ['p:dest', '08:20:00', '08:20:00'],
    ]);
    const fastest = calculateCoverage(storeOf(db), baseRequest).destinations.find(
      (item) => item.stop.id === 'p:dest',
    );
    assert.equal(fastest?.journey.kind, 'transfer');
    const directOnly = calculateCoverage(storeOf(db), {
      ...baseRequest,
      includeTransfers: false,
    }).destinations.find((item) => item.stop.id === 'p:dest');
    assert.equal(directOnly?.journey.kind, 'direct');
    const capped = calculateCoverage(storeOf(db), { ...baseRequest, journeyLimit: 10 });
    const derived = deriveCoverageAtJourneyLimit(
      CoverageResponseSchema.parse(
        calculateCoverage(storeOf(db), { ...baseRequest, journeyLimit: 30 }),
      ),
      10,
      baseRequest.walkMinutes,
    );
    assert.deepEqual(derived, capped);
    assert.equal(
      capped.destinations.some((item) => item.stop.id === 'p:dest'),
      false,
    );
    const noOrigin = calculateCoverage(storeOf(db), {
      ...baseRequest,
      walkMinutes: 1,
      latitude: 54.35135,
    });
    assert.equal(noOrigin.status, 'no_origin_stops');
    const walking = calculateCoverage(storeOf(db), {
      ...baseRequest,
      latitude: 54.3495,
      walkMinutes: 2,
      journeyLimit: 21,
    });
    assert.ok(
      walking.originStops.some(
        (stop) => stop.id === 'p:start' && stop.walkSeconds > 40 && stop.walkSeconds < 50,
      ),
    );
    assert.equal(
      walking.destinations.find((item) => item.stop.id === 'p:dest')?.circle.radiusMeters,
      72,
    );
    const transferTooLong = calculateCoverage(storeOf(db), {
      ...baseRequest,
      minimumTransfer: 5,
    }).destinations.find((item) => item.stop.id === 'p:dest');
    assert.equal(transferTooLong?.journey.kind, 'direct');
  } finally {
    db.close();
  }
});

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
    assert.deepEqual(transfer.path.map((segment) => segment.provider).filter(Boolean), [
      'alpha',
      'beta',
    ]);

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
