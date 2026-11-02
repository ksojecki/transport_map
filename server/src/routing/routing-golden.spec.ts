import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assert, test } from 'vitest';
import { buildCases, runMatrix, summarize } from './golden-matrix.test-utils.ts';
import { fixture, storeOf } from './test-fixtures.test-utils.ts';

const goldenPath = fileURLToPath(new URL('./golden/fixture-matrix.json', import.meta.url));
const dates = {
  main: '2026-10-27',
  previousDay: '2026-10-02',
  exceptions: '2026-10-26',
};

// Stops sit ~100-400 m from each origin; trips chain stops so transfers and rail matter.
function buildFixtureStore() {
  const { db, addProvider, addStop, addTrip } = fixture();
  addProvider('bus', 'bus:weekday');
  db.prepare('INSERT INTO calendar VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(
    'bus',
    'bus:daily',
    '1',
    '1',
    '1',
    '1',
    '1',
    '1',
    '1',
    '20261001',
    '20261031',
  );
  db.prepare('INSERT INTO calendar VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(
    'bus',
    'bus:added',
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
    'bus',
    'bus:weekday',
    '20261026',
    '2',
  );
  db.prepare('INSERT INTO calendar_dates VALUES (?,?,?,?)').run(
    'bus',
    'bus:added',
    '20261026',
    '1',
  );
  addProvider('rail', 'rail:weekday');
  const spots = [
    ['g', 54.344, 18.6404],
    ['s', 54.25, 18.6404],
    ['y', 54.5189, 18.5305],
  ] as const;
  for (const [key, lat, lon] of spots) {
    addStop('bus', `bus:${key}0`, lat + 0.001, lon);
    addStop('bus', `bus:${key}1`, lat + 0.02, lon + 0.02);
    addStop('bus', `bus:${key}2`, lat + 0.05, lon + 0.03);
    addStop('bus', `bus:${key}3`, lat + 0.09, lon + 0.05);
    addStop('rail', `rail:${key}0`, lat - 0.002, lon);
    addStop('rail', `rail:${key}1`, lat + 0.15, lon + 0.1);
    for (const [i, start] of [8, 9, 12, 23].entries()) {
      const hh = String(start).padStart(2, '0');
      const m = i * 2 + 10;
      const t = (min: number) => `${hh}:${String(m + min).padStart(2, '0')}:00`;
      addTrip('bus', `bus:${key}:a${i}`, 'bus:weekday', [
        [`bus:${key}0`, t(0), t(0)],
        [`bus:${key}1`, t(8), t(8)],
        [`bus:${key}2`, t(16), t(16)],
      ]);
      addTrip('bus', `bus:${key}:b${i}`, 'bus:daily', [
        [`bus:${key}2`, t(20), t(20)],
        [`bus:${key}3`, t(30), t(30)],
      ]);
      addTrip('rail', `rail:${key}:${i}`, 'rail:weekday', [
        [`rail:${key}0`, t(2), t(2)],
        [`rail:${key}1`, t(25), t(25)],
      ]);
    }
    // Overnight trips (>=24:00) and an early trip, to exercise the previous-day offset.
    addTrip('bus', `bus:${key}:night`, 'bus:daily', [
      [`bus:${key}0`, '24:05:00', '24:05:00'],
      [`bus:${key}1`, '24:20:00', '24:20:00'],
    ]);
    addTrip('bus', `bus:${key}:early`, 'bus:daily', [
      [`bus:${key}0`, '00:15:00', '00:15:00'],
      [`bus:${key}1`, '00:30:00', '00:30:00'],
    ]);
    addTrip('bus', `bus:${key}:added`, 'bus:added', [
      [`bus:${key}0`, '08:40:00', '08:40:00'],
      [`bus:${key}3`, '08:55:00', '08:55:00'],
    ]);
  }
  db.prepare('UPDATE routes SET route_type=2 WHERE provider=?').run('rail');
  const store = storeOf(db);
  db.close();
  return store;
}

test('fixture matrix is deterministic and matches the committed golden', () => {
  const cases = buildCases(dates);
  const first = runMatrix(buildFixtureStore(), cases);
  const second = runMatrix(buildFixtureStore(), cases);
  assert.deepEqual(first, second);

  const summaries = Object.entries(first).map(([name, json]) => [name, summarize(json)] as const);
  const trivial = summaries
    .filter(([, s]) => s.status !== 'ok' || s.destinations === 0)
    .map(([n]) => n);
  process.stdout.write(
    `fixture cases=${cases.length} trivial=${trivial.length}: ${trivial.join(', ')}\n`,
  );

  if (process.env.UPDATE_GOLDEN === '1' || !existsSync(goldenPath)) {
    mkdirSync(dirname(goldenPath), { recursive: true });
    writeFileSync(
      goldenPath,
      `${JSON.stringify(Object.fromEntries(Object.entries(first).map(([k, v]) => [k, JSON.parse(v)])), null, 1)}\n`,
    );
  }
  const golden = JSON.parse(readFileSync(goldenPath, 'utf8')) as Record<string, unknown>;
  assert.deepEqual(
    Object.fromEntries(Object.entries(first).map(([k, v]) => [k, JSON.parse(v)])),
    golden,
  );
});
