import { describe, expect, it } from 'vitest';
import { TARGET_REGION_BOUNDS } from './index.js';
import { AddressSearchQuerySchema, AddressSearchResponseSchema } from './address.dto.js';

describe('address search contracts', () => {
  it('trims and validates the search query', () => {
    expect(AddressSearchQuerySchema.parse({ q: '  Gdańsk  ' })).toEqual({ q: 'Gdańsk' });
    expect(AddressSearchQuerySchema.safeParse({ q: 'ab' }).success).toBe(false);
    expect(AddressSearchQuerySchema.safeParse({ q: 'x'.repeat(201) }).success).toBe(false);
  });

  it('validates address search results', () => {
    expect(
      AddressSearchResponseSchema.parse({
        results: [{ address: 'Gdańsk', latitude: 54.35, longitude: 18.65 }],
      }).results,
    ).toHaveLength(1);
    expect(
      AddressSearchResponseSchema.safeParse({ results: [{ address: 'Gdańsk' }] }).success,
    ).toBe(false);
  });

  it('describes the region', () => {
    expect(TARGET_REGION_BOUNDS.south).toBeLessThan(TARGET_REGION_BOUNDS.north);
    expect(TARGET_REGION_BOUNDS.west).toBeLessThan(TARGET_REGION_BOUNDS.east);
  });
});
