import { describe, expect, it } from 'vitest';
import { polishHolidays, serviceDayTypeOf } from './dayType.ts';

describe('polishHolidays', () => {
  it('places the Easter-based holidays on their known dates', () => {
    expect(polishHolidays(2026)).toEqual(
      expect.arrayContaining(['2026-04-05', '2026-04-06', '2026-05-24', '2026-06-04']),
    );
    expect(polishHolidays(2027)).toEqual(
      expect.arrayContaining(['2027-03-28', '2027-03-29', '2027-05-16', '2027-05-27']),
    );
  });

  it('adds Christmas Eve only from 2025', () => {
    expect(polishHolidays(2024)).not.toContain('2024-12-24');
    expect(polishHolidays(2026)).toContain('2026-12-24');
  });
});

describe('serviceDayTypeOf', () => {
  it('classifies Epiphany on a Wednesday as sunday', () => {
    expect(serviceDayTypeOf('2027-01-06')).toBe('sunday');
    expect(serviceDayTypeOf('2027-01-07')).toBe('workday');
  });

  it('classifies Christmas Eve by year', () => {
    expect(serviceDayTypeOf('2024-12-24')).toBe('workday');
    expect(serviceDayTypeOf('2026-12-24')).toBe('sunday');
  });

  it('classifies a holiday on a Saturday as sunday and an ordinary Saturday as saturday', () => {
    expect(serviceDayTypeOf('2026-08-15')).toBe('sunday');
    expect(serviceDayTypeOf('2026-08-08')).toBe('saturday');
  });
});
