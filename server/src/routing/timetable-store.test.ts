import { assert, expect, test } from 'vitest';
import { assertFits, buildTimetableStore, loadTimetableStore } from './timetable-store.ts';
import { fixture } from './test-fixtures.test-utils.ts';

function build() {
  const f = fixture();
  f.addProvider('p', 'p:s');
  f.addStop('p', 'p:a', 54.35, 18.65, 'Alpha');
  f.addStop('p', 'p:b', 54.36, 18.66, '');
  f.addStop('p', 'p:bad', Number.NaN, 18.67);
  f.addTrip('p', 'p:t2', 'p:s', [
    ['p:a', '25:10:00', '25:10:30'],
    ['p:b', '25:20:00', '25:20:00'],
  ]);
  f.addTrip('p', 'p:t1', 'p:s', [
    ['p:a', '08:00:00', '08:00:00'],
    ['p:b', '08:10:00', '08:10:00'],
  ]);
  // Tie with p:t1 at stop a, plus a null-time row, a bad-coordinate row and a missing-stop row.
  f.addTrip('p', 'p:t3', 'p:s', [
    ['p:a', '08:00:00', '08:00:00'],
    ['p:b', '', ''],
    ['p:bad', '08:20:00', '08:20:00'],
    ['p:missing', '08:30:00', '08:30:00'],
  ]);
  // Sequence '2' must sort before '10'.
  f.db
    .prepare('INSERT INTO stop_times VALUES (?,?,?,?,?,?,?,?)')
    .run('p', 'p:t4', '09:00:00', '09:00:00', 'p:b', '10', null, null);
  f.db
    .prepare('INSERT INTO stop_times VALUES (?,?,?,?,?,?,?,?)')
    .run('p', 'p:t4', '08:50:00', '08:50:00', 'p:a', '2', '1', '2');
  f.db.prepare('INSERT INTO trips VALUES (?,?,?,?)').run('p', 'p:t4', 'p:noroute', 'p:s');
  // Service whose only rows are skipped still counts as having rows; rail-only service has none for non-rail.
  f.db.prepare('INSERT INTO routes VALUES (?,?,?,?)').run('p', 'p:rail', null, 2);
  f.db.prepare('INSERT INTO trips VALUES (?,?,?,?)').run('p', 'p:t5', 'p:rail', 'p:railsvc');
  f.db
    .prepare('INSERT INTO stop_times VALUES (?,?,?,?,?,?,?,?)')
    .run('p', 'p:t5', 'x', 'x', 'p:a', '1', '0', '0');
  return f;
}

test('round trip keeps rows, ordering, fallbacks and skips', () => {
  const { db } = build();
  const store = loadTimetableStore(buildTimetableStore(db));
  // t1, t2, t3, t4 sorted by trip_id; t3 keeps only its first row, t5 has no kept row.
  assert.equal(store.tripCount, 4);
  assert.equal(store.rowCount, 2 + 2 + 1 + 2);
  assert.equal(store.stopCount, 2);
  assert.deepEqual(
    [0, 1, 2, 3].map((t) => store.tripId(t)),
    ['p:t1', 'p:t2', 'p:t3', 'p:t4'],
  );
  assert.deepEqual(
    [0, 1, 2, 3].map((t) => store.tripStart(t)),
    [0, 2, 4, 5],
  );
  const a = store.stopIndex('p', 'p:a'),
    b = store.stopIndex('p', 'p:b');
  assert.equal(store.stopIndex('p', 'p:bad'), -1);
  assert.equal(store.stopIndex('p', 'p:missing'), -1);
  assert.deepEqual(store.stop(a), {
    provider: 'p',
    id: 'p:a',
    name: 'Alpha',
    latitude: 54.35,
    longitude: 18.65,
  });
  assert.equal(store.stop(b).name, 'p:b');
  // Overnight times keep hours above 24.
  assert.equal(store.rowArrival(2), 25 * 3600 + 10 * 60);
  assert.equal(store.rowDeparture(2), 25 * 3600 + 10 * 60 + 30);
  // Numeric stop_sequence: '2' before '10'; null pickup/drop-off default to 0.
  assert.equal(store.rowStop(5), a);
  assert.equal(store.rowStop(6), b);
  assert.equal(store.rowPosition(6), 1);
  assert.deepEqual(
    [store.rowPickup(5), store.rowDropOff(5), store.rowPickup(6), store.rowDropOff(6)],
    [1, 2, 0, 0],
  );
  // Route name falls back to the route id; unknown route has null type.
  assert.equal(store.tripRouteName(0), 'R');
  assert.equal(store.tripRouteType(0), 3);
  assert.equal(store.tripRouteName(3), 'p:noroute');
  assert.equal(store.tripRouteType(3), null);
  assert.equal(store.tripProvider(0), 'p');
  const service = store.serviceIndex('p', 'p:s');
  assert.equal(store.tripService(0), service);
  assert.equal(store.serviceId(service), 'p:s');
  assert.equal(store.serviceIndex('p', 'nope'), -1);
  // Service flags come from raw rows, rail-aware.
  const rail = store.serviceIndex('p', 'p:railsvc');
  assert.isTrue(store.serviceHasRows(service, true));
  assert.isTrue(store.serviceHasRows(service, false));
  assert.isTrue(store.serviceHasRows(rail, true));
  assert.isFalse(store.serviceHasRows(rail, false));
});

test('departure index is sorted by departure with row-order ties and binary-searchable', () => {
  const store = loadTimetableStore(buildTimetableStore(build().db));
  const a = store.stopIndex('p', 'p:a');
  const all = [...store.departuresAt(a, 0, 1e9)];
  assert.deepEqual(
    all.map((r) => store.rowDeparture(r)),
    [28800, 28800, 31800, 90630],
  );
  assert.deepEqual(
    all.slice(0, 2).map((r) => store.tripId(store.rowTrip(r))),
    ['p:t1', 'p:t3'],
  );
  assert.deepEqual([...store.departuresAt(a, 28800, 28800)], all.slice(0, 2));
  assert.deepEqual([...store.departuresAt(a, 28801, 31800)], [all[2]]);
  assert.lengthOf(store.departuresAt(a, 91000, 99999), 0);
});

test('loads from an unaligned Buffer view', () => {
  const buf = buildTimetableStore(build().db);
  const padded = Buffer.alloc(buf.length + 8);
  buf.copy(padded, 3);
  const view = padded.subarray(3, 3 + buf.length);
  assert.equal(view.byteOffset % 8, 3);
  const store = loadTimetableStore(view);
  assert.equal(store.rowCount, 7);
  assert.equal(store.stop(store.stopIndex('p', 'p:b')).latitude, 54.36);
});

test('refuses values past the width limit', () => {
  expect(() => assertFits(65537, 65536, 'stops')).toThrow('65537 stops exceed the limit of 65536');
  expect(() => assertFits(65536, 65536, 'stops')).not.toThrow();
});

test('refuses bad magic, version, hash and truncation', () => {
  const good = buildTimetableStore(build().db);
  const badMagic = Buffer.from(good);
  badMagic.write('XXXX', 0, 'ascii');
  expect(() => loadTimetableStore(badMagic)).toThrow('bad magic');
  const badVersion = Buffer.from(good);
  badVersion.writeUInt32LE(99, 4);
  expect(() => loadTimetableStore(badVersion)).toThrow('unsupported version 99');
  badVersion.writeUInt32LE(3, 4);
  expect(() => loadTimetableStore(badVersion)).toThrow('unsupported version 3, expected 4');
  const badHash = Buffer.from(good);
  badHash[badHash.length - 9] ^= 1;
  expect(() => loadTimetableStore(badHash)).toThrow('hash mismatch');
  expect(() => loadTimetableStore(good.subarray(0, good.length - 100))).toThrow('truncated');
  expect(() => loadTimetableStore(Buffer.alloc(3))).toThrow('bad magic');
});

test('tripNonRail follows CAST(route_type AS INTEGER), not the parsed route type', () => {
  const f = fixture();
  f.addProvider('p', 'p:s');
  f.addStop('p', 'p:a', 54.35, 18.65);
  f.addStop('p', 'p:b', 54.36, 18.66);
  const stops: Array<[string, string, string]> = [
    ['p:a', '08:00:00', '08:00:00'],
    ['p:b', '08:10:00', '08:10:00'],
  ];
  // '1.5' is stored as REAL 1.5: CAST gives 1 (rail) while the parsed type is null.
  for (const [id, type] of [
    ['bus', 3],
    ['frac', '1.5'],
    ['tram', 0],
  ] as const) {
    f.db.prepare('INSERT INTO routes VALUES (?,?,?,?)').run('p', `p:${id}`, id, type);
    f.addTrip('p', `p:${id}`, 'p:s', stops);
    f.db.prepare('UPDATE trips SET route_id=? WHERE trip_id=?').run(`p:${id}`, `p:${id}`);
  }
  const store = loadTimetableStore(buildTimetableStore(f.db));
  const byId = (id: string) => [0, 1, 2].find((t) => store.tripId(t) === `p:${id}`)!;
  assert.equal(store.tripRouteType(byId('frac')), null);
  assert.deepEqual(
    ['bus', 'frac', 'tram'].map((id) => store.tripNonRail(byId(id))),
    [true, false, true],
  );
});

const shape = (start: string, mid: string, end: string): Array<[string, string, string]> => [
  ['p:a', start, start],
  ['p:b', mid, mid],
  ['p:c', end, end],
];

test('trips sharing a pattern keep their own times, services and tie order', () => {
  const f = fixture();
  f.addProvider('p', 'p:s');
  f.addStop('p', 'p:a', 54.35, 18.65);
  f.addStop('p', 'p:b', 54.36, 18.66);
  f.addStop('p', 'p:c', 54.37, 18.67);
  f.addTrip('p', 'p:t1', 'p:s', shape('08:00:00', '08:10:00', '08:20:00'));
  f.addTrip('p', 'p:t2', 'p:other', shape('09:00:00', '09:10:00', '09:20:00'));
  f.addTrip('p', 'p:t3', 'p:s', shape('25:10:00', '25:20:00', '25:30:00'));
  // Same stops and starts as t1 but a dwell at b, so it is a different pattern; ties with t1 at a.
  f.addTrip('p', 'p:t4', 'p:s', [
    ['p:a', '08:00:00', '08:00:00'],
    ['p:b', '08:10:00', '08:12:00'],
    ['p:c', '08:20:00', '08:20:00'],
  ]);
  const store = loadTimetableStore(buildTimetableStore(f.db));
  const a = store.stopIndex('p', 'p:a'),
    b = store.stopIndex('p', 'p:b');
  assert.equal(store.rowCount, 12);
  assert.deepEqual(
    [0, 1, 2, 3].map((t) => store.tripService(t)),
    [0, 1, 0, 0],
  );
  assert.deepEqual(
    [0, 1, 2, 3].map((t) => store.rowDeparture(store.tripStart(t) + 1)),
    [29400, 33000, 91200, 29520],
  );
  assert.equal(store.rowArrival(store.tripStart(3) + 1), 29400);
  const atA = store.departuresAt(a, 0, 1e9);
  assert.deepEqual(
    [...atA].map((r) => store.tripId(store.rowTrip(r))),
    ['p:t1', 'p:t4', 'p:t2', 'p:t3'],
  );
  assert.deepEqual(
    [...store.departuresAt(b, 29400, 33000)].map((r) => store.rowTrip(r)),
    [0, 3, 1],
  );
  assert.deepEqual([...store.departuresAt(a, 28801, 32399)], []);
  // Every stop's index equals a brute-force sort of all rows by (departure, row).
  for (let s = 0; s < store.stopCount; s++) {
    const expected = Array.from({ length: store.rowCount }, (_, r) => r)
      .filter((r) => store.rowStop(r) === s)
      .toSorted((x, y) => store.rowDeparture(x) - store.rowDeparture(y) || x - y);
    assert.deepEqual([...store.departuresAt(s, -(2 ** 31), 2 ** 31 - 1)], expected);
  }
});

test('departuresAt keep() filters trips and keeps the (departure, row) order', () => {
  const store = loadTimetableStore(buildTimetableStore(build().db));
  const all = [2 ** 31 * -1, 2 ** 31 - 1] as const;
  for (let s = 0; s < store.stopCount; s++) {
    for (const keep of [(t: number) => t % 2 === 0, (t: number) => t !== 0, () => false]) {
      assert.deepEqual(
        [...store.departuresAt(s, ...all, keep)],
        [...store.departuresAt(s, ...all)].filter((r) => keep(store.rowTrip(r))),
      );
    }
  }
  // The tie at stop a (p:t1 and p:t3 both at 08:00) survives the filter in row order.
  const a = store.stopIndex('p', 'p:a');
  assert.isAbove(store.departuresAt(a, ...all, (t) => t !== 0).length, 1);
});
