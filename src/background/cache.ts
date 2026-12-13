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

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
/** How long past its refresh time an answer may still be shown when a refresh fails; older ones are deleted. */
export const STALE_LIMIT = 24 * HOUR;

/** A cache entry too old to serve even as a fallback. Other values in storage (the popup's switch) are never old. */
export const isOld = (value: unknown, now: number): boolean =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as Entry).exp === 'number' &&
  now - (value as Entry).exp >= STALE_LIMIT;

/** Deletes cached answers past the stale limit, so storage keeps no record of coins viewed long ago. */
export async function prune(now: number = Date.now()): Promise<void> {
  const all = await chrome.storage.local.get(null);
  const old = Object.keys(all).filter((key) => isOld(all[key], now));
  if (old.length) await chrome.storage.local.remove(old);
}

/**
 * Returns the cached value for `key` while it is fresh, otherwise runs `load` once (concurrent callers share the
 * same promise) and stores the result for `ttlMs`. A failed load is not cached; a stale value is served instead when
 * there is one, up to a day old, so a rate limit or a short outage keeps the last good figures on screen.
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
    if (entry && !isOld(entry, now())) return entry.v as T;
    throw error;
  }
}
