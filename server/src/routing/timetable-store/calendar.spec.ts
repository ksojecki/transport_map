import type Database from 'better-sqlite3';
import { assert, test } from 'vitest';
import { queryAvailability, queryCoverageBounds } from '../coverage/calendar-bounds.ts';
import { buildTimetableStore, loadTimetableStore } from './store.ts';
import { fixture } from '../coverage/fixtures.test-utils.ts';

// Reference SQL for the active services of one provider on an ISO date.
function activeServices(db: Database.Database, provider: string, date: string): Set<string> {
  const day = date.replaceAll('-', ''),
    weekday = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][
      new Date(`${date}T00:00:00Z`).getUTCDay()
    ];
  const active = new Set(
    (
      db
        .prepare(
          `SELECT service_id FROM calendar WHERE provider=? AND start_date<=? AND end_date>=? AND "${weekday}"='1'`,
        )
        .all(provider, day, day) as Array<{ service_id: string }>
    ).map((r) => r.service_id),
  );
  for (const row of db
    .prepare('SELECT service_id, exception_type FROM calendar_dates WHERE provider=? AND date=?')
    .all(provider, day) as Array<{ service_id: string; exception_type: string }>) {
    if (row.exception_type === '1') {
      active.add(row.service_id);
    } else if (row.exception_type === '2') {
      active.delete(row.service_id);
    }
  }
  return active;
}

function calendarFixture() {
  const f = fixture();
  const stops: Array<[string, string, string]> = [
    ['p:a', '08:00:00', '08:00:00'],
    ['p:b', '08:10:00', '08:10:00'],
  ];
  for (const provider of ['p', 'q']) {
    f.addProvider(provider, `${provider}:s`);
    f.addStop(provider, `${provider}:a`, 54.35, 18.65);
    f.addStop(provider, `${provider}:b`, 54.36, 18.66);
    f.addTrip(provider, `${provider}:t`, `${provider}:s`, [
      [`${provider}:a`, '08:00:00', '08:00:00'],
      [`${provider}:b`, '08:10:00', '08:10:00'],
    ]);
  }
  // Orphan feed rows: a stop without stop_times, a bad-coordinate stop, a stop of a trip-less provider.
  f.addStop('p', 'p:lone', 54.4, 18.7);
  f.addStop('p', 'p:bad', Number.NaN, 18.7);
  f.addTrip('p', 'p:tx', 'p:extra', [stops[0], stops[1]]);
  f.addTrip('p', 'p:ty', 'p:sun', [stops[0], stops[1]]);
  f.addTrip('p', 'p:tz', 'p:nocal', [stops[0], stops[1]]);
  f.db.prepare('INSERT INTO routes VALUES (?,?,?,?)').run('p', 'p:rail', 'RL', 2);
  f.db.prepare('INSERT INTO trips VALUES (?,?,?,?)').run('p', 'p:tr', 'p:rail', 'p:railsvc');
  f.db
    .prepare('INSERT INTO stop_times VALUES (?,?,?,?,?,?,?,?)')
    .run('p', 'p:tr', '09:00:00', '09:00:00', 'p:a', '1', '0', '0');
  f.db
    .prepare('INSERT INTO calendar VALUES (?,?,?,?,?,?,?,?,?,?,?)')
    .run('p', 'p:sun', '0', '0', '0', '0', '0', '0', '1', '20261001', '20261130');
  f.db
    .prepare('INSERT INTO calendar VALUES (?,?,?,?,?,?,?,?,?,?,?)')
    .run('p', 'p:railsvc', '1', '1', '1', '1', '1', '1', '1', '20260901', '20261231');
  const exception = f.db.prepare('INSERT INTO calendar_dates VALUES (?,?,?,?)');
  exception.run('p', 'p:s', '20261003', '1');
  exception.run('p', 'p:s', '20261005', '2');
  exception.run('p', 'p:extra', '20261201', '1');
  exception.run('p', 'p:extra', '20261201', '2');
  exception.run('p', 'p:extra', '20261202', '2');
  exception.run('p', 'p:extra', '20261202', '1');
  exception.run('p', 'p:s', '20261006', '3');
  exception.run('p', 'p:unknown', '20261006', '1');
  return f;
}

test('calendar data, coverage bounds, availability and stop order match the SQLite results', () => {
  const { db } = calendarFixture();
  const store = loadTimetableStore(buildTimetableStore(db));
  // Dates across calendar edges, exceptions and the month boundary.
  for (let day = 0; day < 120; day++) {
    const date = new Date(Date.UTC(2026, 8, 20 + day)).toISOString().slice(0, 10);
    for (const provider of ['p', 'q']) {
      const expected = [...activeServices(db, provider, date)]
        .map((id) => store.serviceIndex(provider, id))
        .filter((index) => index >= 0);
      const actual = [...store.activeServiceIndices(Number(date.replaceAll('-', '')))].filter(
        (index) => store.serviceProvider(index) === provider,
      );
      assert.sameMembers(actual, expected, date);
    }
  }
  for (const includeRail of [true, false]) {
    assert.deepEqual(store.coverageBounds(includeRail), queryCoverageBounds(db, includeRail));
    assert.deepEqual(store.availability(includeRail), queryAvailability(db, includeRail));
  }
  assert.deepEqual(store.availability(false), { start: '2026-10-01', end: '2026-12-02' });
  const grid = (
    db.prepare('SELECT provider,stop_id,stop_lat,stop_lon FROM stops').all() as Array<{
      provider: string;
      stop_id: string;
      stop_lat: string;
      stop_lon: string;
    }>
  )
    .filter((r) => Number.isFinite(Number(r.stop_lat)) && Number.isFinite(Number(r.stop_lon)))
    .map((r) => store.stopIndex(r.provider, r.stop_id))
    .filter((index) => index >= 0);
  assert.deepEqual([...store.stopGridOrder()], grid);
  assert.isAbove(grid.length, 2);
});
