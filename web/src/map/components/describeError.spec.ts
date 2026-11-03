import { describe, expect, it } from 'vitest';
import type { TFunction } from 'i18next';
import { ApiError } from '../api';
import { describeError } from './describeError';

const t = ((key: string) => key) as unknown as TFunction;

describe('describeError', () => {
  it('uses a localized message for 429 without a server text', () => {
    expect(describeError(new ApiError(429), t)).toBe('results.rateLimited');
  });
});
