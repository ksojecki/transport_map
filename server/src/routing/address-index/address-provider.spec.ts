import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createAddressLookup,
  createLruCache,
  createThrottle,
  EMPTY_TTL_MS,
  HIT_TTL_MS,
  normalizeQuery,
  providerUserAgent,
} from './address-provider.ts';

afterEach(() => {
  vi.useRealTimers();
});

describe('normalizeQuery', () => {
  it('trims, lowercases and collapses whitespace', () => {
    expect(normalizeQuery('  Długa   1,\tGDAŃSK ')).toBe('długa 1, gdańsk');
  });
});

describe('createLruCache', () => {
  it('evicts the least recently used key and expires entries', () => {
    let clock = 0;
    const cache = createLruCache<number>(2, () => clock);
    cache.set('a', 1, 100);
    cache.set('b', 2, 100);
    expect(cache.get('a')).toBe(1);
    cache.set('c', 3, 100);
    expect(cache.get('b')).toBeUndefined();
    clock = 100;
    expect(cache.get('a')).toBeUndefined();
    expect(cache.size).toBe(1);
  });
});

describe('createAddressLookup', () => {
  it('coalesces identical in-flight calls and serves later ones from cache', async () => {
    const lookup = createAddressLookup<string[]>({ intervalMs: 0 });
    const load = vi.fn<() => Promise<string[]>>(async () => ['hit']);
    const results = await Promise.all([lookup('k', load), lookup('k', load), lookup('k', load)]);
    expect(results).toEqual([['hit'], ['hit'], ['hit']]);
    await lookup('k', load);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('keeps hits for days and empty results for about a minute', async () => {
    let clock = 0;
    const lookup = createAddressLookup<string[]>({ intervalMs: 0, now: () => clock });
    const hit = vi.fn<() => Promise<string[]>>(async () => ['x']);
    const empty = vi.fn<() => Promise<string[]>>(async () => []);
    await lookup('hit', hit);
    await lookup('empty', empty);
    clock = EMPTY_TTL_MS;
    await lookup('hit', hit);
    await lookup('empty', empty);
    expect(hit).toHaveBeenCalledTimes(1);
    expect(empty).toHaveBeenCalledTimes(2);
    clock = HIT_TTL_MS;
    await lookup('hit', hit);
    expect(hit).toHaveBeenCalledTimes(2);
  });

  it('does not cache failures', async () => {
    const lookup = createAddressLookup<string[]>({ intervalMs: 0 });
    const load = vi.fn<() => Promise<string[]>>().mockRejectedValueOnce(new Error('boom'));
    load.mockResolvedValue(['ok']);
    await expect(lookup('k', load)).rejects.toThrow('boom');
    await expect(lookup('k', load)).resolves.toEqual(['ok']);
  });
});

describe('createThrottle', () => {
  it('starts at most one task per interval, in order', async () => {
    vi.useFakeTimers();
    const throttle = createThrottle(1000);
    const starts: number[] = [];
    const task = async () => {
      starts.push(Date.now());
    };
    const done = Promise.all([throttle(task), throttle(task), throttle(task)]);
    await vi.advanceTimersByTimeAsync(2000);
    await done;
    expect(starts[1]! - starts[0]!).toBeGreaterThanOrEqual(1000);
    expect(starts[2]! - starts[1]!).toBeGreaterThanOrEqual(1000);
  });
});

describe('providerUserAgent', () => {
  it('includes the configured contact or honours an override', () => {
    expect(providerUserAgent({ ADDRESS_PROVIDER_CONTACT: 'ops@example.com' })).toBe(
      'transport-heat-map/1.0 (ops@example.com)',
    );
    expect(providerUserAgent({ ADDRESS_PROVIDER_USER_AGENT: 'custom/2' })).toBe('custom/2');
  });
});
