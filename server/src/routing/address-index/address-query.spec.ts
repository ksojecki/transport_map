import { describe, expect, it } from 'vitest';
import { normalizeQuery } from './address-query.ts';

describe('normalizeQuery', () => {
  it('trims, lowercases and collapses whitespace', () => {
    expect(normalizeQuery('  Długa   1,\tGDAŃSK ')).toBe('długa 1, gdańsk');
  });
});
