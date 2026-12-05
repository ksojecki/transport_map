export type AppLocale = 'en' | 'pl';

const localeTag: Record<AppLocale, string> = {
  en: 'en-GB',
  pl: 'pl-PL',
};

/** Maps an i18next language tag to the supported application locale. */
export function normalizeAppLocale(language: string | undefined): AppLocale {
  return language?.toLowerCase().startsWith('pl') ? 'pl' : 'en';
}

export function formatDate(value: string | Date, locale: AppLocale): string {
  const dateOnly = typeof value === 'string' && /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  let date: Date;
  if (dateOnly) {
    date = new Date(
      Date.UTC(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]), 12),
    );
  } else if (value instanceof Date) {
    date = value;
  } else {
    date = new Date(value);
  }

  return new Intl.DateTimeFormat(localeTag[locale], {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    ...(dateOnly ? { timeZone: 'UTC' } : {}),
  }).format(date);
}
