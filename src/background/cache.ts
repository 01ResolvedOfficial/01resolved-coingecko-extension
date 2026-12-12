/** Minimal storage backend, so tests can run without Chrome. */
export interface Store {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
}

export const chromeStore: Store = {
  get: async (key) => (await chrome.storage.local.get(key))[key],
  set: (key, value) => chrome.storage.local.set({ [key]: value }),
};

interface Entry {
  v: unknown;
  exp: number;
}

const inflight = new Map<string, Promise<unknown>>();

/**
 * Returns the cached value for `key` while it is fresh, otherwise runs `load` once (concurrent callers share the
 * same promise) and stores the result for `ttlMs`. A failed load is not cached; a stale value is served instead when
 * there is one, so a rate limit or an outage keeps the last good figures on screen.
 */
export async function cached<T>(
  key: string,
  ttlMs: number,
  load: () => Promise<T>,
  store: Store = chromeStore,
  now: () => number = Date.now,
): Promise<T> {
  const entry = (await store.get(key)) as Entry | undefined;
  if (entry && entry.exp > now()) return entry.v as T;

  let pending = inflight.get(key) as Promise<T> | undefined;
  if (!pending) {
    pending = load()
      .then(async (v) => {
        await store.set(key, { v, exp: now() + ttlMs } satisfies Entry);
        return v;
      })
      .finally(() => inflight.delete(key));
    inflight.set(key, pending);
  }
  try {
    return await pending;
  } catch (error) {
    if (entry) return entry.v as T;
    throw error;
  }
}

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
