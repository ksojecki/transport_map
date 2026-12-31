export type ServiceDayType = 'workday' | 'saturday' | 'sunday';

const FIXED_HOLIDAYS: readonly [month: number, day: number][] = [
  [1, 1], // New Year's Day
  [1, 6], // Epiphany
  [5, 1], // Labour Day
  [5, 3], // Constitution Day
  [8, 15], // Assumption of Mary
  [11, 1], // All Saints' Day
  [11, 11], // Independence Day
  [12, 25], // Christmas Day
  [12, 26], // Second Day of Christmas
];

/** Christmas Eve became a public holiday in 2025. */
const CHRISTMAS_EVE_FIRST_YEAR = 2025;

function isoDate(year: number, month: number, day: number): string {
  return new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10);
}

/** Epact of the Gregorian computus (Meeus/Jones/Butcher): the age of the moon on 1 January. */
function easterEpact(year: number): number {
  const century = Math.floor(year / 100);
  const solarCorrection = Math.floor((century + 8) / 25);
  const lunarCorrection = Math.floor((century - solarCorrection + 1) / 3);
  return (19 * (year % 19) + century - Math.floor(century / 4) - lunarCorrection + 15) % 30;
}

/** Easter Sunday in the Gregorian calendar (Meeus/Jones/Butcher computus), as an ISO date. */
function easterSunday(year: number): string {
  const epact = easterEpact(year);
  const century = Math.floor(year / 100);
  const yearOfCentury = year % 100;
  const weekdayOffset =
    (32 + 2 * (century % 4) + 2 * Math.floor(yearOfCentury / 4) - epact - (yearOfCentury % 4)) % 7;
  const monthIndex = Math.floor(((year % 19) + 11 * epact + 22 * weekdayOffset) / 451);
  const dayNumber = epact + weekdayOffset - 7 * monthIndex + 114;
  return isoDate(year, Math.floor(dayNumber / 31), (dayNumber % 31) + 1);
}

function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number);

  return isoDate(year, month, day + days);
}

/** Polish public holidays of the given year as ISO dates, including the movable Easter-based ones. */
export function polishHolidays(year: number): string[] {
  const easter = easterSunday(year);
  const fixed = FIXED_HOLIDAYS.map(([month, day]) => isoDate(year, month, day));
  if (year >= CHRISTMAS_EVE_FIRST_YEAR) {
    fixed.push(isoDate(year, 12, 24));
  }
  return [
    ...fixed,
    easter, // Easter Sunday
    addDays(easter, 1), // Easter Monday
    addDays(easter, 49), // Pentecost
    addDays(easter, 60), // Corpus Christi
  ];
}

/** Holidays run a Sunday timetable, so they are classified like Sunday. */
export function serviceDayTypeOf(date: string): ServiceDayType {
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();

  if (weekday === 0 || polishHolidays(Number(date.slice(0, 4))).includes(date)) {
    return 'sunday';
  }

  return weekday === 6 ? 'saturday' : 'workday';
}
