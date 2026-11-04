import type { AppLocale } from '@ksojecki/platform-web-platform';

export const MAX_JOURNEY_MINUTES = 90;
export const WALK_METERS_PER_MINUTE = 72;

export const DISTANCE_GRADIENT_COLORS = ['#16a34a', '#eab308', '#dc2626'] as const;

/** Green (0 min), yellow (45 min), to red (90 min) for a journey duration. */
export function journeyColor(seconds: number): string {
  const progress = Math.max(0, Math.min(1, seconds / (MAX_JOURNEY_MINUTES * 60)));
  const [from, to, segmentProgress] =
    progress <= 0.5
      ? [DISTANCE_GRADIENT_COLORS[0], DISTANCE_GRADIENT_COLORS[1], progress * 2]
      : [DISTANCE_GRADIENT_COLORS[1], DISTANCE_GRADIENT_COLORS[2], (progress - 0.5) * 2];
  const channels = [1, 3, 5].map((index) =>
    Math.round(
      parseInt(from.slice(index, index + 2), 16) +
        (parseInt(to.slice(index, index + 2), 16) - parseInt(from.slice(index, index + 2), 16)) *
          segmentProgress,
    )
      .toString(16)
      .padStart(2, '0'),
  );
  return `#${channels.join('')}`;
}

const localeTag: Record<AppLocale, string> = { en: 'en-GB', pl: 'pl-PL' };

export function formatCount(
  value: number,
  locale: AppLocale,
  options?: Intl.NumberFormatOptions,
): string {
  return value.toLocaleString(localeTag[locale], options);
}

export function walkMeters(minutes: number): number {
  return Math.round(minutes * WALK_METERS_PER_MINUTE);
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

export function defaultTravelDate(now = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function defaultTravelTime(now = new Date()): string {
  return `${pad(now.getHours())}:${pad(now.getMinutes())}`;
}
