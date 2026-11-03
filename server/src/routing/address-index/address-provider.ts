export const HIT_TTL_MS = 3 * 24 * 60 * 60 * 1000;
export const EMPTY_TTL_MS = 60 * 1000;
export const CACHE_CAPACITY = 1000;
export const PROVIDER_INTERVAL_MS = 1000;

/** The upstream geocoder answered 429 (or the sibling "overused" 403). */
export class ProviderRateLimitedError extends Error {
  constructor() {
    super('Address provider rate limit reached');
    this.name = 'ProviderRateLimitedError';
  }
}

export function normalizeQuery(query: string): string {
  return query.trim().replace(/\s+/g, ' ').toLocaleLowerCase('pl');
}

type Entry<T> = { value: T; expiresAt: number };

/** Insertion-ordered LRU: a read re-inserts the key, the oldest key is evicted first. */
export function createLruCache<T>(capacity: number, now: () => number = Date.now) {
  const entries = new Map<string, Entry<T>>();
  return {
    get(key: string): T | undefined {
      const entry = entries.get(key);
      if (!entry) {
        return undefined;
      }
      entries.delete(key);
      if (entry.expiresAt <= now()) {
        return undefined;
      }
      entries.set(key, entry);
      return entry.value;
    },
    set(key: string, value: T, ttlMs: number) {
      entries.delete(key);
      entries.set(key, { value, expiresAt: now() + ttlMs });
      const oldest = entries.keys().next();
      if (entries.size > capacity && !oldest.done) {
        entries.delete(oldest.value);
      }
    },
    get size() {
      return entries.size;
    },
  };
}

/** Runs tasks one at a time, starting each at least `intervalMs` after the previous start. */
export function createThrottle(intervalMs: number, now: () => number = Date.now) {
  let tail: Promise<unknown> = Promise.resolve();
  let lastStart = Number.NEGATIVE_INFINITY;
  return <T>(task: () => Promise<T>): Promise<T> => {
    const run = tail.then(async () => {
      const wait = lastStart + intervalMs - now();
      if (wait > 0) {
        await new Promise((resolve) => setTimeout(resolve, wait));
      }
      lastStart = now();
      return task();
    });
    tail = run.catch(() => undefined);
    return run;
  };
}

export type AddressLookupOptions = {
  intervalMs?: number;
  now?: () => number;
  capacity?: number;
};

/**
 * Caches provider answers by normalized query, shares one in-flight call between identical
 * requests and funnels every outbound call through a single throttle.
 * Failures are never cached.
 */
export function createAddressLookup<T extends { length: number }>(
  options: AddressLookupOptions = {},
) {
  const now = options.now ?? Date.now;
  const cache = createLruCache<T>(options.capacity ?? CACHE_CAPACITY, now);
  const throttle = createThrottle(options.intervalMs ?? PROVIDER_INTERVAL_MS, now);
  const inFlight = new Map<string, Promise<T>>();

  return (key: string, load: () => Promise<T>): Promise<T> => {
    const cached = cache.get(key);
    if (cached) {
      return Promise.resolve(cached);
    }
    const pending = inFlight.get(key);
    if (pending) {
      return pending;
    }
    const call = throttle(load)
      .then((value) => {
        cache.set(key, value, value.length > 0 ? HIT_TTL_MS : EMPTY_TTL_MS);
        return value;
      })
      .finally(() => {
        inFlight.delete(key);
      });
    inFlight.set(key, call);
    return call;
  };
}

export function providerUserAgent(env: NodeJS.ProcessEnv = process.env): string {
  const contact = env.ADDRESS_PROVIDER_CONTACT?.trim();
  return (
    env.ADDRESS_PROVIDER_USER_AGENT?.trim() ||
    `transport-heat-map/1.0 (${contact || 'set ADDRESS_PROVIDER_CONTACT'})`
  );
}
