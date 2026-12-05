import { describe, expect, it } from 'vitest';
import { ErrorResponseSchema } from './error.dto.js';
import { HealthResponseSchema } from './health.dto.js';

describe('health and error contracts', () => {
  it('validates the health response', () => {
    expect(HealthResponseSchema.parse({ status: 'ok', database: 'ready' })).toEqual({
      status: 'ok',
      database: 'ready',
    });
  });

  it('validates the JSON error envelope', () => {
    expect(ErrorResponseSchema.parse({ error: 'Not found' })).toEqual({ error: 'Not found' });
    expect(ErrorResponseSchema.safeParse({ message: 'Not found' }).success).toBe(false);
  });
});
