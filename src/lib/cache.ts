interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

/**
 * In-memory TTL cache with in-flight request deduplication.
 * Protects server RPC/API rate limits (e.g. 50 RPS OrbitFlare cap) when multiple
 * concurrent clients inspect the same wallet or market catalog.
 */
export class TtlCache<T> {
  private readonly store = new Map<string, CacheEntry<T>>();
  private readonly inFlight = new Map<string, Promise<T>>();

  /**
   * @param defaultTtlMs - Default time-to-live for cached values in milliseconds.
   * @param maxEntries - Upper bound on stored entries; the oldest are evicted first.
   */
  constructor(
    private readonly defaultTtlMs: number,
    private readonly maxEntries = 500
  ) {}

  get size(): number {
    return this.store.size;
  }

  /**
   * Returns a cached value if fresh, otherwise deduplicates concurrent `loader` calls
   * under the same key and stores the resolved value for `ttlMs`.
   *
   * @param key - Unique cache key.
   * @param loader - Async producer invoked on cache miss.
   * @param ttlMs - Optional TTL override in milliseconds.
   * @returns Fresh or newly loaded value.
   */
  async getOrSet(key: string, loader: () => Promise<T>, ttlMs = this.defaultTtlMs): Promise<T> {
    const now = Date.now();
    const existing = this.store.get(key);
    if (existing && existing.expiresAt > now) {
      return existing.value;
    }

    // POURQUOI: Déduplication des promesses en vol (single-flight) pour qu'un pic
    // de 10 requêtes simultanées sur le même preset démo ne déclenche qu'un seul appel RPC.
    const pending = this.inFlight.get(key);
    if (pending) {
      return pending;
    }

    const promise = loader()
      .then((value) => {
        const storedAt = Date.now();
        this.store.delete(key);
        for (const [oldKey, entry] of this.store) {
          if (entry.expiresAt > storedAt && this.store.size < this.maxEntries) break;
          this.store.delete(oldKey);
        }
        this.store.set(key, { value, expiresAt: storedAt + ttlMs });
        this.inFlight.delete(key);
        return value;
      })
      .catch((error: unknown) => {
        this.inFlight.delete(key);
        throw error;
      });

    this.inFlight.set(key, promise);
    return promise;
  }

  /** Clears all cached entries (useful in unit tests). */
  clear(): void {
    this.store.clear();
    this.inFlight.clear();
  }
}
