import { describe, expect, it } from 'vitest';
import { groupDelaysIntoCells, type StopLocation } from './delay-cells.ts';

const stops: Record<string, StopLocation> = {
  'gdansk:1': { name: 'Main', latitude: 54.35, longitude: 18.65 },
  'gdansk:2': { name: 'Side', latitude: 54.3501, longitude: 18.6501 },
  'gdansk:3': { name: 'Far', latitude: 54.4, longitude: 18.65 },
};

function resolveStop(provider: string, stopId: string): StopLocation | undefined {
  return stops[`${provider}:${stopId}`];
}

describe('groupDelaysIntoCells', () => {
  it('groups stops into cells with median delay, trip count and the busiest stop', () => {
    const cells = groupDelaysIntoCells(
      [
        { provider: 'gdansk', stopId: '1', delaySec: 10 },
        { provider: 'gdansk', stopId: '1', delaySec: 30 },
        { provider: 'gdansk', stopId: '2', delaySec: 50 },
        { provider: 'gdansk', stopId: '1', delaySec: 20 },
        { provider: 'gdansk', stopId: '3', delaySec: 60 },
      ],
      resolveStop,
    );

    expect(cells).toHaveLength(2);
    const [busy, far] = cells;
    expect(busy).toMatchObject({ stopName: 'Main', medianDelaySec: 25, tripCount: 4 });
    expect(far).toMatchObject({ stopName: 'Far', medianDelaySec: 60, tripCount: 1 });
  });

  it('uses the middle value for an odd count and skips stops missing from the store', () => {
    const cells = groupDelaysIntoCells(
      [
        { provider: 'gdansk', stopId: '3', delaySec: 100 },
        { provider: 'gdansk', stopId: '3', delaySec: 5 },
        { provider: 'gdansk', stopId: '3', delaySec: 60 },
        { provider: 'gdansk', stopId: '999', delaySec: 1000 },
      ],
      resolveStop,
    );

    expect(cells).toHaveLength(1);
    expect(cells[0]).toMatchObject({ medianDelaySec: 60, tripCount: 3 });
  });
});
