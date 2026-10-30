import type { Stop } from './routing-stops.ts';

// A virtual trip is a store trip replayed with a service-day offset (0 today, -86400 previous day).
export type Vtrip = { trip: number; offset: number };
export type Leg = { trip: Vtrip; board: number; end: number; walkFrom?: Stop };
export type Journey = {
  arrival: number;
  departure: number;
  walkSeconds: number;
  transferWaitSeconds: number;
  legs: Leg[];
};
