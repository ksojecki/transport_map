import { useEffect, useState } from 'react';
import { getAvailability, type TravelAvailability } from '../api';
import type { TravelOptions } from './useTravelOptions';

export function useTravelAvailability(
  options: TravelOptions,
  setOption: <K extends keyof TravelOptions>(key: K, value: TravelOptions[K]) => void,
) {
  const [result, setResult] = useState<{
    includeRail: boolean;
    availability?: TravelAvailability;
    failed?: boolean;
  } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const value = await getAvailability(options.includeRail, controller.signal);
        if (!controller.signal.aborted) {
          setResult({ includeRail: options.includeRail, availability: value });
        }
      } catch {
        if (!controller.signal.aborted) {
          setResult({ includeRail: options.includeRail, failed: true });
        }
      }
    })();
    return () => controller.abort();
  }, [options.includeRail]);

  const availability =
    result?.includeRail === options.includeRail ? (result.availability ?? null) : null;
  const failed = result?.includeRail === options.includeRail && result.failed === true;

  useEffect(() => {
    if (!availability?.start || !availability.end) {
      return;
    }
    if (options.date < availability.start || options.date > availability.end) {
      setOption('date', availability.start);
    }
    if (options.date === availability.end && options.time > '22:30') {
      setOption('time', '22:30');
    }
  }, [availability, options.date, options.time, setOption]);

  return { availability, failed };
}
