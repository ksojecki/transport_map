import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { buildContours, type ContourSource } from './contours.ts';

// Deterministic LCG so the inputs never change.
function sourcesFor(seed: number, count: number): ContourSource[] {
  let state = seed;
  const next = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
  return Array.from({ length: count }, (_, index) => ({
    point: { latitude: 54.35 + (next() - 0.5) * 0.2, longitude: 18.65 + (next() - 0.5) * 0.3 },
    minutes: index === 0 ? 0 : next() * 80,
    radiusMeters: index === 0 ? 400 : 100 + next() * 1500,
  }));
}

const digest = (value: unknown) =>
  createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 16);

// Digests come from the pre-optimisation implementation and pin its exact output.
const cases: Array<[number, number, number, string]> = [
  [1, 5, 90, '5c15a87e91e8f58d'],
  [2, 40, 90, 'f0cb9d9373172482'],
  [3, 200, 60, '209046402ac5b0f8'],
  [4, 800, 90, 'e623e5e9efadd71b'],
];

describe('buildContours', () => {
  it.each(cases)('keeps the reference output for seed %i', (seed, count, maximum, expected) => {
    expect(digest(buildContours(sourcesFor(seed, count), maximum))).toBe(expected);
  });

  it('returns nothing without sources or below ten minutes', () => {
    expect(buildContours([], 90)).toEqual([]);
    expect(buildContours(sourcesFor(1, 3), 9)).toEqual([]);
  });
});
