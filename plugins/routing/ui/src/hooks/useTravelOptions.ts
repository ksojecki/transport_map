import { useCallback, useState } from 'react';
import { defaultTravelDate, defaultTravelTime } from '../utils/journey';
export interface TravelOptions {
  date: string;
  time: string;
  journeyLimit: number;
  walkMinutes: number;
  minimumTransfer: number;
  includeTransfers: boolean;
  includeRail: boolean;
}

export function defaultTravelOptions(now = new Date()): TravelOptions {
  const [hour, minute] = defaultTravelTime(now).split(':');
  return {
    date: defaultTravelDate(now),
    time: `${hour}:${String(Math.floor(Number(minute) / 5) * 5).padStart(2, '0')}`,
    journeyLimit: 20,
    walkMinutes: 5,
    minimumTransfer: 2,
    includeTransfers: true,
    includeRail: true,
  };
}

export function useTravelOptions() {
  const [options, setOptions] = useState<TravelOptions>(() => defaultTravelOptions());
  const setOption = useCallback(
    <K extends keyof TravelOptions>(key: K, value: TravelOptions[K]) =>
      setOptions((current) => ({ ...current, [key]: value })),
    [],
  );

  return { options, setOption };
}
