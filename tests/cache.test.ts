import { describe, expect, it, vi } from 'vitest';
import { cached, HOUR, isOld, type Store } from '../src/background/cache';

const memory = (): Store & { data: Map<string, unknown> } => {
  const data = new Map<string, unknown>();
  return { data, get: async (k) => data.get(k), set: async (k, v) => void data.set(k, v) };
};

describe('cached', () => {
  it('serves a fresh value without loading again', async () => {
    const store = memory();
    const load = vi.fn(async () => 1);
    expect(await cached('k', 1000, load, store, () => 0)).toBe(1);
    expect(await cached('k', 1000, load, store, () => 500)).toBe(1);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('loads again once expired', async () => {
    const store = memory();
    let n = 0;
    const load = async () => ++n;
    await cached('k', 1000, load, store, () => 0);
    expect(await cached('k', 1000, load, store, () => 1001)).toBe(2);
  });

  it('shares one load between concurrent callers', async () => {
    const store = memory();
    const load = vi.fn(() => new Promise<number>((resolve) => setTimeout(() => resolve(7), 5)));
    const results = await Promise.all([cached('k', 1000, load, store), cached('k', 1000, load, store)]);
    expect(results).toEqual([7, 7]);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('keeps the last good value when a reload fails', async () => {
    const store = memory();
    await cached(
      'k',
      1000,
      async () => 'good',
      store,
      () => 0,
    );
    expect(
      await cached(
        'k',
        1000,
        async () => Promise.reject(new Error('429')),
        store,
        () => 5000,
      ),
    ).toBe('good');
  });

  it('stops serving a stale value a day after it expired', async () => {
    const store = memory();
    await cached(
      'k',
      1000,
      async () => 'old',
      store,
      () => 0,
    );
    const fail = async () => Promise.reject(new Error('down'));
    expect(await cached('k', 1000, fail, store, () => 1000 + 24 * HOUR - 1)).toBe('old');
    await expect(cached('k', 1000, fail, store, () => 1000 + 24 * HOUR)).rejects.toThrow('down');
  });

  it('marks only cache entries a day past expiry as old', () => {
    expect(isOld({ v: 1, exp: 0 }, 24 * HOUR)).toBe(true);
    expect(isOld({ v: 1, exp: 0 }, 24 * HOUR - 1)).toBe(false);
    expect(isOld(true, 10 * 24 * HOUR)).toBe(false);
    expect(isOld(null, 10 * 24 * HOUR)).toBe(false);
  });

  it('does not cache a failure', async () => {
    const store = memory();
    await expect(cached('k', 1000, async () => Promise.reject(new Error('down')), store)).rejects.toThrow('down');
    expect(store.data.has('k')).toBe(false);
  });
});
