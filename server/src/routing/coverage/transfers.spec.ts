import { assert, test } from 'vitest';
import {
  CoverageResponseSchema,
  deriveCoverageAtJourneyLimit,
} from '@ksojecki/transport-heat-map-shared';
import { calculateCoverage } from './coverage.ts';
import { baseRequest, fixture, storeOf } from './fixtures.test-utils.ts';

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
    assert.deepEqual(
      end.path.filter((segment) => segment.kind === 'ride').map((segment) => segment.provider),
      ['alpha', 'beta'],
    );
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
