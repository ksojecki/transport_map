import { useState } from 'react';
import type { RouteLinesMode } from '../draw/routeLinesMode';

/** Display only, so it stays out of `TravelOptions`, which are sent to the coverage API. */
export function useRouteLines() {
  const [mode, onChange] = useState<RouteLinesMode>('auto');
  return { mode, onChange };
}
