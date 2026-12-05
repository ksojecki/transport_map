import { describe, expect, it } from 'vitest';
import { forEachSequential, mapSequential } from './sequential.ts';

describe('sequential helpers', () => {
  it('runs tasks one at a time in order and returns mapped results', async () => {
    const events: string[] = [];
    const results = await mapSequential([1, 2, 3], async (item) => {
      events.push(`start ${item}`);
      await Promise.resolve();
      events.push(`end ${item}`);
      return item * 2;
    });
    expect(results).toEqual([2, 4, 6]);
    expect(events).toEqual(['start 1', 'end 1', 'start 2', 'end 2', 'start 3', 'end 3']);
  });

  it('stops at the first rejection', async () => {
    const seen: number[] = [];
    await expect(
      forEachSequential([1, 2, 3], async (item) => {
        seen.push(item);
        if (item === 2) {
          throw new Error('boom');
        }
      }),
    ).rejects.toThrow('boom');
    expect(seen).toEqual([1, 2]);
  });
});
