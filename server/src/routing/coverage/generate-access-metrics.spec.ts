import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, assert, beforeEach, test } from 'vitest';
import { readStoreSha256 } from '../timetable-store/header.ts';
import { buildTimetableStore } from '../timetable-store/store.ts';
import { fixture } from './fixtures.test-utils.ts';
import { isBenchmarksFresh, pickDefaultDates } from './generate-access-metrics.ts';

let directory: string;

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'access-benchmarks-'));
});

afterEach(() => {
  rmSync(directory, { recursive: true, force: true });
});

// Stops only enter the store through a trip, so each stop gets one.
function writeStore(name: string, stops: string[]): string {
  const { db, addProvider, addStop, addTrip } = fixture();
  try {
    addProvider('alpha');
    stops.forEach((stop, index) => addStop('alpha', stop, 54.35 + index * 0.01, 18.65));
    addTrip(
      'alpha',
      'alpha:trip',
      'alpha:weekday',
      stops.map((stop, index) => [
        stop,
        `08:${String(index).padStart(2, '0')}:00`,
        `08:${String(index).padStart(2, '0')}:00`,
      ]),
    );
    const path = join(directory, name);
    writeFileSync(path, buildTimetableStore(db));
    return path;
  } finally {
    db.close();
  }
}

function writeBenchmarks(storeSha256: string): string {
  const path = join(directory, 'access-benchmarks.json');
  const payload = {
    storeSha256,
    minimumTransfer: 2,
    dates: { workday: '2026-11-04', sunday: '2026-11-08' },
    variants: [],
  };
  writeFileSync(path, JSON.stringify(payload));
  return path;
}

test('benchmarks are fresh only while the store hash matches', () => {
  const storePath = writeStore('timetable.bin', ['alpha:one']);
  const benchmarksPath = writeBenchmarks(readStoreSha256(storePath));
  assert.isTrue(isBenchmarksFresh(storePath, benchmarksPath));

  const rebuiltPath = writeStore('rebuilt.bin', ['alpha:one', 'alpha:two']);
  assert.notEqual(readStoreSha256(rebuiltPath), readStoreSha256(storePath));
  assert.isFalse(isBenchmarksFresh(rebuiltPath, benchmarksPath));
});

test('missing, unparsable or stale-shaped benchmarks are not fresh', () => {
  const storePath = writeStore('timetable.bin', ['alpha:one']);
  assert.isFalse(isBenchmarksFresh(storePath, join(directory, 'missing.json')));

  const broken = join(directory, 'broken.json');
  writeFileSync(broken, '{ not json');
  assert.isFalse(isBenchmarksFresh(storePath, broken));

  const wrongShape = join(directory, 'shape.json');
  writeFileSync(wrongShape, JSON.stringify({ storeSha256: readStoreSha256(storePath) }));
  assert.isFalse(isBenchmarksFresh(storePath, wrongShape));
});

test('store header hash is the SHA-256 over the body after the header', () => {
  const storePath = writeStore('timetable.bin', ['alpha:one']);
  const body = readFileSync(storePath).subarray(48);
  assert.equal(readStoreSha256(storePath), createHash('sha256').update(body).digest('hex'));
});

test('default workday skips a public holiday to the following Wednesday', () => {
  assert.deepEqual(pickDefaultDates('2027-01-05'), {
    workday: '2027-01-13',
    sunday: '2027-01-10',
  });
  assert.equal(pickDefaultDates('2027-01-07').workday, '2027-01-13');
});
