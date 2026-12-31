type CacheEntry<T> = { value: Promise<T>; expiresAt: number };

/** Keeps one value for `ttlMs`; concurrent callers share the in-flight load. A failed load is not kept. */
export function createTtlCache<T>(ttlMs: number) {
  let entry: CacheEntry<T> | undefined;

  return {
    get(load: () => Promise<T>): Promise<T> {
      if (entry && entry.expiresAt > Date.now()) {
        return entry.value;
      }
      const current: CacheEntry<T> = { value: load(), expiresAt: Date.now() + ttlMs };
      entry = current;
      current.value.catch(() => {
        if (entry === current) {
          entry = undefined;
        }
      });
      return current.value;
    },
  };
}
