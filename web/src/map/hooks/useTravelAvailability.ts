import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getAvailability, type TravelAvailability } from '../api';
import type { TravelOptions } from './useTravelOptions';

export function useTravelAvailability(
  options: TravelOptions,
  setOption: <K extends keyof TravelOptions>(key: K, value: TravelOptions[K]) => void,
) {
  const query = useQuery({
    queryKey: ['transport-heat-map', 'availability', options.includeRail],
    queryFn: ({ signal }) => getAvailability(options.includeRail, signal),
    // Imported feed coverage changes with the database refresh, not during normal page use.
    staleTime: 60 * 60 * 1000,
    retry: false,
  });
  const availability: TravelAvailability | null = query.data ?? null;
  const failed = query.isError;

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
    if (!availability.observedTimingAvailable && options.timingMode !== 'scheduled') {
      setOption('timingMode', 'scheduled');
    }
  }, [availability, options.date, options.time, options.timingMode, setOption]);

  return { availability, failed };
}
