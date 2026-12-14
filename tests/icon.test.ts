import { describe, expect, it, vi } from 'vitest';

vi.stubGlobal('chrome', {
  runtime: { onMessage: { addListener: () => undefined } },
  storage: { local: { get: async () => ({}), remove: async () => undefined } },
});
const { icon } = await import('../src/background/index');

describe('token icons', () => {
  it('fetches only from CoinGecko image CDN', async () => {
    const fetcher = vi.fn(
      async () => new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'image/png' } }),
    );
    expect(await icon('https://ipfs.io/ipfs/abc', fetcher)).toBeNull();
    expect(await icon('http://coin-images.coingecko.com/x.png', fetcher)).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
    expect(await icon('https://coin-images.coingecko.com/coins/images/1/large/x.png', fetcher)).toBe(
      'data:image/png;base64,AQID',
    );
  });

  it('skips non-images and large files, and throws on a failed fetch so it is not cached', async () => {
    const big = vi.fn(
      async () => new Response('x', { headers: { 'content-type': 'image/png', 'content-length': '999999' } }),
    );
    expect(await icon('https://coin-images.coingecko.com/a.png', big)).toBeNull();
    const html = vi.fn(async () => new Response('<html>', { headers: { 'content-type': 'text/html' } }));
    expect(await icon('https://coin-images.coingecko.com/a.png', html)).toBeNull();
    const down = vi.fn(async () => new Response('no', { status: 503 }));
    await expect(icon('https://coin-images.coingecko.com/a.png', down)).rejects.toThrow('Icon 503');
  });
});
