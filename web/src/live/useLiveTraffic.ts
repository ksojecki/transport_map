import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getLiveTraffic } from '../map/api';

const REFRESH_MS = 60 * 1000;

/** Polls the live traffic snapshot; a failed refresh keeps the last data (`refreshFailed`). */
export function useLiveTraffic() {
  const query = useQuery({
    queryKey: ['transport-heat-map', 'live-traffic'],
    queryFn: ({ signal }) => getLiveTraffic(signal),
    refetchInterval: REFRESH_MS,
    retry: false,
  });
  // Ages are measured against this clock; it ticks with the refresh interval, so an old reading turns outdated without a new fetch.
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), REFRESH_MS);
    return () => clearInterval(timer);
  }, []);
  return {
    nowMs,
    data: query.data,
    failed: query.isError && query.data === undefined,
    refreshFailed: query.isError && query.data !== undefined,
    updatedAt: query.dataUpdatedAt,
    refetch: () => void query.refetch(),
  };
}
