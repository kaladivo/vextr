import type { Secp } from "./secp";

/** Results of curve work that is needed again and again. The least recently used one goes first. */
export type Cache<T> = {
  get(secp: Secp, id: string, make: () => T): T;
  forget(secp: Secp): void;
};

export function createCache<T>(size: number): Cache<T> {
  const caches = new WeakMap<Secp, Map<string, T>>();
  return {
    get(secp, id, make) {
      const cache = caches.get(secp) ?? new Map<string, T>();
      caches.set(secp, cache);
      const value = cache.get(id) ?? make();
      // Deleting first moves the entry to the end, so the first entry is the least recently used.
      cache.delete(id);
      cache.set(id, value);
      const [oldest] = cache.keys();
      if (cache.size > size && oldest !== undefined) cache.delete(oldest);
      return value;
    },
    forget: (secp) => void caches.delete(secp),
  };
}
