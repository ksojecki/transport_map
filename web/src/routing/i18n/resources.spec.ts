import { describe, expect, it } from 'vitest';
import { en } from './en';
import { pl } from './pl';

function keys(value: object, prefix = ''): string[] {
  return Object.entries(value).flatMap(([key, child]) =>
    typeof child === 'object' && child !== null
      ? keys(child, `${prefix}${key}.`)
      : [`${prefix}${key}`],
  );
}

describe('routing resources', () => {
  it('defines the same keys in English and Polish', () => {
    expect(keys(en)).toEqual(keys(pl));
  });
});
