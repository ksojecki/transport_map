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

describe('privacy resources', () => {
  it('defines the same keys in English and Polish', () => {
    expect(keys(en)).toEqual(keys(pl));
  });

  it('has the same number of policy sections and paragraphs in each language', () => {
    expect(pl.policy.sections.map((section) => section.paragraphs.length)).toEqual(
      en.policy.sections.map((section) => section.paragraphs.length),
    );
  });
});
