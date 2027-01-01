import { describe, expect, it } from 'vitest';
import {
  classifyRoad,
  classifyRoadSpeed,
  delayLevel,
  delayRadius,
  pairRoadLines,
  rankFreshRoads,
  rankHottestDelays,
  roadLevel,
  speedLevel,
  type LiveDelay,
  type LiveRoad,
  type LiveRoadSpeed,
} from './liveClassification';

const NOW_MS = Date.parse('2026-12-31T12:00:00.000Z');
const MINUTE_MS = 60_000;

function road(overrides: Partial<LiveRoad> = {}): LiveRoad {
  return {
    segmentId: 'segment-1',
    coordinates: [
      [18.5, 54.5],
      [18.51, 54.51],
    ],
    intensity: 50,
    usualBusy: 100,
    measuredAt: new Date(NOW_MS - MINUTE_MS).toISOString(),
    ...overrides,
  };
}

function roadSpeed(overrides: Partial<LiveRoadSpeed> = {}): LiveRoadSpeed {
  return {
    segmentId: 'speed-1',
    coordinates: [
      [18.5, 54.5],
      [18.51, 54.51],
    ],
    speed: 30,
    usualSpeed: 60,
    measuredAt: new Date(NOW_MS - MINUTE_MS).toISOString(),
    ...overrides,
  };
}

function delay(overrides: Partial<LiveDelay> = {}): LiveDelay {
  return {
    latitude: 54.5,
    longitude: 18.5,
    stopName: 'Stop',
    medianDelaySec: 60,
    tripCount: 3,
    ...overrides,
  };
}

describe('live traffic classification', () => {
  it('places road ratios on the level boundaries', () => {
    expect(roadLevel(0.39)).toBe('quiet');
    expect(roadLevel(0.4)).toBe('moderate');
    expect(roadLevel(0.69)).toBe('moderate');
    expect(roadLevel(0.7)).toBe('busy');
    expect(roadLevel(0.89)).toBe('busy');
    expect(roadLevel(0.9)).toBe('veryBusy');
    expect(roadLevel(1.5)).toBe('veryBusy');
  });

  it('marks a road without a usable baseline as neutral, whatever its intensity', () => {
    expect(classifyRoad(road({ usualBusy: null }), NOW_MS)).toMatchObject({
      status: 'noBaseline',
      ratio: null,
    });
    expect(classifyRoad(road({ usualBusy: 0 }), NOW_MS)).toMatchObject({
      status: 'noBaseline',
      ratio: null,
    });
  });

  it('classifies a fresh road by its ratio to the usual level', () => {
    expect(classifyRoad(road({ intensity: 95, usualBusy: 100 }), NOW_MS)).toMatchObject({
      status: 'veryBusy',
      ratio: 0.95,
      ageMinutes: 1,
    });
  });

  it('keeps a reading exactly 30 minutes old fresh and marks older readings outdated', () => {
    const thirtyMinutes = road({ measuredAt: new Date(NOW_MS - 30 * MINUTE_MS).toISOString() });
    const thirtyOneMinutes = road({
      intensity: 150,
      measuredAt: new Date(NOW_MS - 31 * MINUTE_MS).toISOString(),
    });

    expect(classifyRoad(thirtyMinutes, NOW_MS).status).toBe('moderate');
    expect(classifyRoad(thirtyOneMinutes, NOW_MS)).toMatchObject({
      status: 'outdated',
      ageMinutes: 31,
    });
  });

  it('never ranks an outdated or baseline-less road as hot', () => {
    const roads = [
      road({
        segmentId: 'stale',
        intensity: 300,
        measuredAt: new Date(NOW_MS - 45 * MINUTE_MS).toISOString(),
      }),
      road({ segmentId: 'nobase', intensity: 300, usualBusy: null }),
      road({ segmentId: 'fresh', intensity: 80 }),
    ];

    expect(rankFreshRoads(roads, NOW_MS).map(({ road: item }) => item.segmentId)).toEqual([
      'fresh',
    ]);
  });

  it('places delays on the four delay bands', () => {
    expect(delayLevel(60)).toBe('quiet');
    expect(delayLevel(61)).toBe('moderate');
    expect(delayLevel(180)).toBe('moderate');
    expect(delayLevel(181)).toBe('busy');
    expect(delayLevel(300)).toBe('busy');
    expect(delayLevel(301)).toBe('veryBusy');
  });

  it('clamps the delay radius by trip count', () => {
    expect(delayRadius(0)).toBe(5);
    expect(delayRadius(3)).toBe(8);
    expect(delayRadius(100)).toBe(12);
  });

  it('ranks the five longest delays with at least two trips', () => {
    const delays = [
      delay({ stopName: 'single', medianDelaySec: 900, tripCount: 1 }),
      ...[400, 500, 100, 300, 200, 600].map((seconds, index) =>
        delay({ stopName: `stop-${index}`, medianDelaySec: seconds, tripCount: 2 }),
      ),
    ];

    expect(rankHottestDelays(delays).map((item) => item.stopName)).toEqual([
      'stop-5',
      'stop-1',
      'stop-0',
      'stop-3',
      'stop-4',
    ]);
  });

  it('ranks the five hottest fresh roads by ratio', () => {
    const roads = [30, 90, 60, 120, 75, 45, 110].map((intensity, index) =>
      road({ segmentId: `road-${index}`, intensity }),
    );

    const ranked = rankFreshRoads(roads, NOW_MS);
    expect(ranked).toHaveLength(5);
    expect(ranked.map(({ road: item }) => item.segmentId)).toEqual([
      'road-3',
      'road-6',
      'road-1',
      'road-4',
      'road-2',
    ]);
  });

  it('places speed ratios on the level boundaries, with the slow end hottest', () => {
    expect(speedLevel(0.85)).toBe('quiet');
    expect(speedLevel(0.84)).toBe('moderate');
    expect(speedLevel(0.65)).toBe('moderate');
    expect(speedLevel(0.64)).toBe('busy');
    expect(speedLevel(0.4)).toBe('busy');
    expect(speedLevel(0.39)).toBe('veryBusy');
  });

  it('classifies a fresh road speed by its ratio to the usual speed', () => {
    expect(classifyRoadSpeed(roadSpeed({ speed: 30, usualSpeed: 60 }), NOW_MS)).toMatchObject({
      status: 'busy',
      ratio: 0.5,
      ageMinutes: 1,
    });
  });

  it('pairs a segment in both feeds into one intensity line that carries its speed', () => {
    const lines = pairRoadLines(
      [road({ segmentId: 'both', intensity: 95 })],
      [roadSpeed({ segmentId: 'both', speed: 30 })],
      NOW_MS,
    );

    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      kind: 'intensity',
      road: { segmentId: 'both' },
      speed: { segmentId: 'both' },
      reading: { status: 'veryBusy' },
    });
  });

  it('draws a paired segment as a speed-only line when its intensity has no usable reading', () => {
    const noBaseline = pairRoadLines(
      [road({ segmentId: 'both', usualBusy: null })],
      [roadSpeed({ segmentId: 'both', speed: 30 })],
      NOW_MS,
    );
    const outdated = pairRoadLines(
      [road({ segmentId: 'both', measuredAt: new Date(NOW_MS - 45 * MINUTE_MS).toISOString() })],
      [roadSpeed({ segmentId: 'both', speed: 30 })],
      NOW_MS,
    );

    expect(noBaseline).toHaveLength(1);
    expect(noBaseline[0]).toMatchObject({
      kind: 'speed',
      speed: { segmentId: 'both' },
      reading: { status: 'busy', ratio: 0.5 },
    });
    expect(outdated).toHaveLength(1);
    expect(outdated[0]).toMatchObject({
      kind: 'speed',
      speed: { segmentId: 'both' },
      reading: { status: 'busy' },
    });
  });

  it('keeps intensity-only and speed-only segments as they were', () => {
    const intensityOnly = pairRoadLines([road({ segmentId: 'road-only' })], [], NOW_MS);
    const speedOnly = pairRoadLines([], [roadSpeed({ segmentId: 'speed-only' })], NOW_MS);
    const unusableIntensityOnly = pairRoadLines(
      [road({ segmentId: 'road-only', usualBusy: null })],
      [],
      NOW_MS,
    );

    expect(intensityOnly).toMatchObject([
      { kind: 'intensity', road: { segmentId: 'road-only' }, speed: null },
    ]);
    expect(speedOnly).toMatchObject([{ kind: 'speed', speed: { segmentId: 'speed-only' } }]);
    expect(unusableIntensityOnly).toMatchObject([
      { kind: 'intensity', reading: { status: 'noBaseline' } },
    ]);
  });

  it('draws every road ranked as fresh as an intensity line, even when paired with speed', () => {
    const roads = [30, 90, 60, 120, 75, 45, 110].map((intensity, index) =>
      road({ segmentId: `road-${index}`, intensity }),
    );
    const speeds = roads.map((item) => roadSpeed({ segmentId: item.segmentId }));

    const rankedIds = rankFreshRoads(roads, NOW_MS).map(({ road: item }) => item.segmentId);
    const lines = pairRoadLines(roads, speeds, NOW_MS);

    expect(rankedIds).toHaveLength(5);
    for (const segmentId of rankedIds) {
      expect(lines).toContainEqual(
        expect.objectContaining({
          kind: 'intensity',
          road: expect.objectContaining({ segmentId }),
        }),
      );
    }
  });

  it('marks a road speed older than 30 minutes as outdated', () => {
    const stale = roadSpeed({
      speed: 10,
      measuredAt: new Date(NOW_MS - 31 * MINUTE_MS).toISOString(),
    });

    expect(classifyRoadSpeed(stale, NOW_MS)).toMatchObject({
      status: 'outdated',
      ageMinutes: 31,
    });
  });
});
