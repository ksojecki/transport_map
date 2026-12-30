import { describe, expect, it } from 'vitest';
import { CoverageRequestSchema } from './coverage.dto.js';

const request = {
  latitude: 54.352,
  longitude: 18.646,
  date: '2026-10-26',
  time: '08:00',
  journeyLimit: 30,
  walkMinutes: 5,
  minimumTransfer: 2,
  includeTransfers: true,
};

describe('CoverageRequestSchema', () => {
  it('accepts valid boundary values and strips unknown properties', () => {
    expect(
      CoverageRequestSchema.parse({
        ...request,
        latitude: -90,
        longitude: 180,
        journeyLimit: 0,
        walkMinutes: 15,
        minimumTransfer: 5,
        ignored: 'extra',
      }),
    ).not.toHaveProperty('ignored');
    expect(CoverageRequestSchema.parse(request).includeRail).toBe(true);
    expect(CoverageRequestSchema.parse(request).timingMode).toBe('scheduled');
    expect(CoverageRequestSchema.parse({ ...request, timingMode: 'typical' }).timingMode).toBe(
      'typical',
    );
    expect(CoverageRequestSchema.parse({ ...request, timingMode: 'pessimistic' }).timingMode).toBe(
      'pessimistic',
    );
  });

  it.each([
    { date: '2026-02-30' },
    { date: '2026-2-03' },
    { time: '24:00' },
    { latitude: 90.01 },
    { longitude: -180.01 },
    { journeyLimit: 90.1 },
    { walkMinutes: -0.1 },
    { minimumTransfer: 5.1 },
    { includeTransfers: 1 },
    { timingMode: 'invalid' },
    { latitude: Number.POSITIVE_INFINITY },
  ])('rejects invalid input %o', (override) => {
    expect(CoverageRequestSchema.safeParse({ ...request, ...override }).success).toBe(false);
  });
});
