import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ServiceDayType } from '@ksojecki/transport-heat-map-shared';
import { describe, expect, it } from 'vitest';
import { calculateCoverage } from './coverage.ts';
import { baseRequest, fixture, storeOf } from './fixtures.test-utils.ts';
import { loadObservedDelayProfiles, parseObservedDelayProfiles } from './observed-delays.ts';

interface TestBucket {
  provider: string;
  routeId: string;
  stopId: string;
  dayType: ServiceDayType;
  timeBucket: number;
  p50DelaySec: number;
  p85DelaySec: number;
  cancelRate: number;
  sampleCount: number;
}

function encodeTestObservedDelays(buckets: readonly TestBucket[]): Buffer {
  const dayCode: Record<ServiceDayType, number> = { workday: 0, saturday: 1, sunday: 2 };
  const indexOf = new Map<string, number>();
  const strings: string[] = [];
  const intern = (value: string) => {
    if (!indexOf.has(value)) {
      indexOf.set(value, strings.length);
      strings.push(value);
    }
  };
  for (const b of buckets) {
    intern(b.provider);
    intern(b.routeId);
    intern(b.stopId);
  }
  const encodedStrings = strings.map((s) => Buffer.from(s, 'utf8'));
  const rawStrLen = encodedStrings.reduce((acc, buf) => acc + 2 + buf.length, 4);
  const strLen = (rawStrLen + 3) & ~3;
  const strBuf = Buffer.alloc(strLen);
  strBuf.writeUInt32LE(strings.length, 0);
  let pos = 4;
  for (const buf of encodedStrings) {
    strBuf.writeUInt16LE(buf.length, pos);
    pos += 2;
    buf.copy(strBuf, pos);
    pos += buf.length;
  }
  const bucketBuf = Buffer.alloc(buckets.length * 28);
  buckets.forEach((b, i) => {
    const off = i * 28;
    bucketBuf.writeUInt32LE(indexOf.get(b.provider) ?? 0, off);
    bucketBuf.writeUInt32LE(indexOf.get(b.routeId) ?? 0, off + 4);
    bucketBuf.writeUInt32LE(indexOf.get(b.stopId) ?? 0, off + 8);
    bucketBuf.writeUInt16LE(dayCode[b.dayType], off + 12);
    bucketBuf.writeUInt16LE(b.timeBucket, off + 14);
    bucketBuf.writeInt32LE(b.p50DelaySec, off + 16);
    bucketBuf.writeInt32LE(b.p85DelaySec, off + 20);
    bucketBuf.writeUInt16LE(Math.round(b.cancelRate * 10_000), off + 24);
    bucketBuf.writeUInt16LE(b.sampleCount, off + 26);
  });
  const payload = Buffer.concat([strBuf, bucketBuf]);
  const header = Buffer.alloc(48);
  header.write('HMOD', 0, 4, 'ascii');
  header.writeUInt32LE(1, 4);
  header.writeUInt32LE(strBuf.length, 8);
  header.writeUInt32LE(buckets.length, 12);
  createHash('sha256').update(payload).digest().copy(header, 16);
  return Buffer.concat([header, payload]);
}

describe('observed delay profiles in coverage calculation', () => {
  it('gracefully returns undefined when observed-delays.bin is absent or corrupt', () => {
    const dir = mkdtempSync(join(tmpdir(), 'hmod-test-'));
    try {
      const logs: string[] = [];
      expect(
        loadObservedDelayProfiles(join(dir, 'missing.bin'), (m) => logs.push(m)),
      ).toBeUndefined();

      const corruptPath = join(dir, 'corrupt.bin');
      writeFileSync(corruptPath, Buffer.from('not-a-valid-hmod-file'));
      expect(loadObservedDelayProfiles(corruptPath, (m) => logs.push(m))).toBeUndefined();

      const emptyPath = join(dir, 'empty.bin');
      writeFileSync(emptyPath, encodeTestObservedDelays([]));
      expect(loadObservedDelayProfiles(emptyPath, (m) => logs.push(m))).toBeUndefined();
      expect(logs.length).toBe(3);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('keeps scheduled mode identical, applies typical/pessimistic delays, clamps monotonically, and falls back for uncovered providers', () => {
    const f = fixture();
    f.addProvider('gdansk');
    f.addProvider('skm');
    f.addStop('gdansk', 'G1', 54.35, 18.65);
    f.addStop('gdansk', 'G2', 54.36, 18.65);
    f.addStop('gdansk', 'G3', 54.37, 18.65);
    f.addTrip('gdansk', 't1', 'gdansk:weekday', [
      ['G1', '08:05:00', '08:05:00'],
      ['G2', '08:10:00', '08:10:00'],
      ['G3', '08:12:00', '08:12:00'],
    ]);
    f.addStop('skm', 'S1', 54.35, 18.65);
    f.addStop('skm', 'S2', 54.38, 18.65);
    f.addTrip('skm', 't2', 'skm:weekday', [
      ['S1', '08:05:00', '08:05:00'],
      ['S2', '08:15:00', '08:15:00'],
    ]);
    const store = storeOf(f.db);

    // 08:00..08:30 is timeBucket 16. Use raw (unprefixed) collector route/stop IDs
    // while the timetable store holds provider-namespaced IDs (`gdansk:route`, `G1`...).
    const profiles = parseObservedDelayProfiles(
      encodeTestObservedDelays([
        {
          provider: 'gdansk',
          routeId: 'route',
          stopId: 'G1',
          dayType: 'workday',
          timeBucket: 16,
          p50DelaySec: 60,
          p85DelaySec: 120,
          cancelRate: 0,
          sampleCount: 30,
        },
        {
          provider: 'gdansk',
          routeId: 'route',
          stopId: 'G2',
          dayType: 'workday',
          timeBucket: 16,
          p50DelaySec: 300,
          p85DelaySec: 600,
          cancelRate: 0.02,
          sampleCount: 30,
        },
        {
          provider: 'gdansk',
          routeId: 'route',
          stopId: 'G3',
          dayType: 'workday',
          timeBucket: 16,
          p50DelaySec: 60,
          p85DelaySec: 60,
          cancelRate: 0,
          sampleCount: 30,
        },
      ]),
    );

    const staticNoProfiles = calculateCoverage(store, { ...baseRequest, timingMode: 'typical' });
    expect(staticNoProfiles.timing).toEqual({
      mode: 'scheduled',
      available: false,
      providers: [
        { provider: 'gdansk', mode: 'scheduled' },
        { provider: 'skm', mode: 'scheduled' },
      ],
    });

    const scheduledWithProfiles = calculateCoverage(
      store,
      { ...baseRequest, timingMode: 'scheduled' },
      profiles,
    );
    expect(scheduledWithProfiles.destinations).toEqual(staticNoProfiles.destinations);

    const typical = calculateCoverage(store, { ...baseRequest, timingMode: 'typical' }, profiles);
    const pessimistic = calculateCoverage(
      store,
      { ...baseRequest, timingMode: 'pessimistic' },
      profiles,
    );

    expect(typical.timing).toEqual({
      mode: 'typical',
      available: true,
      providers: [
        { provider: 'gdansk', mode: 'observed' },
        { provider: 'skm', mode: 'scheduled' },
      ],
    });

    const arrOf = (res: typeof typical, stopId: string) =>
      res.destinations.find((d) => d.stop.id === stopId)?.journey.arrival;

    // G2 scheduled 08:10 (29400), typical +300 -> 29700, pessimistic +600 -> 30000
    expect(arrOf(scheduledWithProfiles, 'G2')).toBe(29_400);
    expect(arrOf(typical, 'G2')).toBe(29_700);
    expect(arrOf(pessimistic, 'G2')).toBe(30_000);

    // Monotonicity: G3 scheduled 08:12 (29520) + 60 = 29580 < G2 adjusted (29700 / 30000),
    // so G3 is clamped to >= G2 adjusted departure.
    expect(arrOf(typical, 'G3')).toBeGreaterThanOrEqual(arrOf(typical, 'G2') ?? 0);
    expect(arrOf(pessimistic, 'G3')).toBeGreaterThanOrEqual(arrOf(pessimistic, 'G2') ?? 0);

    // Uncovered provider SKM stays at static 08:15 (29700) in all modes
    expect(arrOf(typical, 'S2')).toBe(29_700);
    expect(arrOf(pessimistic, 'S2')).toBe(29_700);
  });
});
