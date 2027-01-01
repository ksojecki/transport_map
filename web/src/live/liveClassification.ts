import type { LiveTrafficResponse } from '@ksojecki/transport-heat-map-shared';
import { DISTANCE_GRADIENT_COLORS } from '../map/journey';

export type LiveRoad = LiveTrafficResponse['roads'][number];
export type LiveRoadSpeed = LiveTrafficResponse['roadSpeeds'][number];
export type LiveDelay = LiveTrafficResponse['delays'][number];

const MINUTE_MS = 60_000;
/** A road reading older than this is shown as outdated and never coloured as hot. */
export const LIVE_STALE_MINUTES = 30;
const RANKING_LIMIT = 5;
const HOT_DELAY_MIN_TRIPS = 2;
const DELAY_RADIUS_MIN = 5;
const DELAY_RADIUS_MAX = 12;

/** One ordered scale, shared by roads (intensity against the usual busy level) and delays (median delay). */
export const LIVE_LEVELS = ['quiet', 'moderate', 'busy', 'veryBusy'] as const;
export type LiveLevel = (typeof LIVE_LEVELS)[number];
export type RoadStatus = LiveLevel | 'noBaseline' | 'outdated';

export interface RoadReading {
  status: RoadStatus;
  /** Intensity over the usual busy level; null without a usable baseline. */
  ratio: number | null;
  ageMinutes: number;
}

export interface RankedRoad {
  road: LiveRoad;
  reading: RoadReading;
}

/** Light follows the coverage map's green-yellow-red gradient; busy is the yellow-red midpoint. */
const LIGHT_SCALE: Record<LiveLevel, string> = {
  quiet: DISTANCE_GRADIENT_COLORS[0],
  moderate: DISTANCE_GRADIENT_COLORS[1],
  busy: '#e36d17',
  veryBusy: DISTANCE_GRADIENT_COLORS[2],
};
/** Dark is pale yellow to red, lightened so the hot end stays visible on the dark basemap. */
const DARK_SCALE: Record<LiveLevel, string> = {
  quiet: '#fff7bc',
  moderate: '#fec44f',
  busy: '#f46d43',
  veryBusy: '#d73027',
};

/** Grey for roads without a baseline (solid) and outdated readings (dashed); dark mode needs 3:1 on the dark panel and basemap. */
const GREY_COLORS = {
  light: { neutral: '#8c8c8c', outdated: '#6b6b6b' },
  dark: { neutral: '#bdbdbd', outdated: '#9e9e9e' },
};

export function liveScaleColors(dark: boolean): Record<LiveLevel, string> {
  return dark ? DARK_SCALE : LIGHT_SCALE;
}

export function liveGreyColors(dark: boolean): { neutral: string; outdated: string } {
  return dark ? GREY_COLORS.dark : GREY_COLORS.light;
}

export function roadLevel(ratio: number): LiveLevel {
  if (ratio < 0.4) {
    return 'quiet';
  }
  if (ratio < 0.7) {
    return 'moderate';
  }
  if (ratio < 0.9) {
    return 'busy';
  }
  return 'veryBusy';
}

/** Speed over the usual speed: the slower the traffic, the hotter the road. */
export function speedLevel(ratio: number): LiveLevel {
  if (ratio >= 0.85) {
    return 'quiet';
  }
  if (ratio >= 0.65) {
    return 'moderate';
  }
  if (ratio >= 0.4) {
    return 'busy';
  }
  return 'veryBusy';
}

export function delayLevel(medianDelaySec: number): LiveLevel {
  if (medianDelaySec <= 60) {
    return 'quiet';
  }
  if (medianDelaySec <= 180) {
    return 'moderate';
  }
  if (medianDelaySec <= 300) {
    return 'busy';
  }
  return 'veryBusy';
}

export function delayRadius(tripCount: number): number {
  return Math.min(DELAY_RADIUS_MAX, Math.max(DELAY_RADIUS_MIN, DELAY_RADIUS_MIN + tripCount));
}

function classifyReading(
  measuredAt: string,
  ratio: number | null,
  nowMs: number,
  levelOf: (ratio: number) => LiveLevel,
): RoadReading {
  const ageMs = nowMs - Date.parse(measuredAt);
  const ageMinutes = Math.max(0, Math.floor(ageMs / MINUTE_MS));
  if (ageMs > LIVE_STALE_MINUTES * MINUTE_MS) {
    return { status: 'outdated', ratio, ageMinutes };
  }
  if (ratio === null) {
    return { status: 'noBaseline', ratio, ageMinutes };
  }
  return { status: levelOf(ratio), ratio, ageMinutes };
}

export function classifyRoad(road: LiveRoad, nowMs: number): RoadReading {
  const ratio =
    road.usualBusy === null || road.usualBusy === 0 ? null : road.intensity / road.usualBusy;
  return classifyReading(road.measuredAt, ratio, nowMs, roadLevel);
}

export function classifyRoadSpeed(road: LiveRoadSpeed, nowMs: number): RoadReading {
  return classifyReading(road.measuredAt, road.speed / road.usualSpeed, nowMs, speedLevel);
}

/** A reading that can be ranked and coloured as a level: fresh and with a baseline. */
export function isUsableReading(reading: RoadReading): boolean {
  return reading.status !== 'noBaseline' && reading.status !== 'outdated';
}

/** One drawn line per segment: an intensity road (with its speed, if any) or a speed-only road. */
export type RoadLine =
  | { kind: 'intensity'; road: LiveRoad; speed: LiveRoadSpeed | null; reading: RoadReading }
  | { kind: 'speed'; speed: LiveRoadSpeed; reading: RoadReading };

/** Pairs intensity and speed by segmentId; an unusable intensity reading yields to the speed line. */
export function pairRoadLines(
  roads: LiveRoad[],
  roadSpeeds: LiveRoadSpeed[],
  nowMs: number,
): RoadLine[] {
  const speedsById = new Map(roadSpeeds.map((speed) => [speed.segmentId, speed]));
  const intensityIds = new Set(roads.map((road) => road.segmentId));
  const intensityLines = roads.map((road): RoadLine => {
    const reading = classifyRoad(road, nowMs);
    const speed = speedsById.get(road.segmentId) ?? null;
    if (speed && !isUsableReading(reading)) {
      return { kind: 'speed', speed, reading: classifyRoadSpeed(speed, nowMs) };
    }
    return { kind: 'intensity', road, speed, reading };
  });
  const speedOnlyLines = roadSpeeds
    .filter((speed) => !intensityIds.has(speed.segmentId))
    .map((speed): RoadLine => ({ kind: 'speed', speed, reading: classifyRoadSpeed(speed, nowMs) }));
  return [...intensityLines, ...speedOnlyLines];
}

/** Fresh roads with a baseline, hottest first. */
export function rankFreshRoads(roads: LiveRoad[], nowMs: number): RankedRoad[] {
  return roads
    .map((road) => ({ road, reading: classifyRoad(road, nowMs) }))
    .filter(({ reading }) => isUsableReading(reading))
    .toSorted((first, second) => second.reading.ratio! - first.reading.ratio!)
    .slice(0, RANKING_LIMIT);
}

/** Delay cells with at least two trips, longest median delay first. */
export function rankHottestDelays(delays: LiveDelay[]): LiveDelay[] {
  return delays
    .filter((delay) => delay.tripCount >= HOT_DELAY_MIN_TRIPS)
    .toSorted((first, second) => second.medianDelaySec - first.medianDelaySec)
    .slice(0, RANKING_LIMIT);
}
