import { beforeEach, describe, expect, it, vi } from 'vitest';
import { coinIcon } from '../src/adapters/coingecko';
import { fixtureKey } from '../src/adapters/fixture-key';
import { metricLabel, toMonths, yesterdayUtc } from '../src/adapters/resolved';
import { coinIdFromPath } from '../src/content/anchors';

const UMBRA = 'PRVT6TB7uss3FrUd2D9xs2zqDBsa3GbMJMwCQsgmeta';
const ORE = 'oreoU2P8bN6jkk3jbaiVxYnG1dCXcYxwhwyK9jSybcp';
const JUP = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';

// Whether 01Resolved's list of buyback tokens can be read.
let trackedList = true;

const store = new Map<string, unknown>();
const calls: string[] = [];

// A Chrome stand-in: storage in memory, message listeners collected.
vi.stubGlobal('chrome', {
  storage: {
    local: {
      get: async (key: string | string[]) =>
        Object.fromEntries(
          [key]
            .flat()
            .map((k) => [k, store.get(k)])
            .filter(([, v]) => v !== undefined),
        ),
      set: async (items: Record<string, unknown>) => {
        for (const [k, v] of Object.entries(items)) store.set(k, v);
      },
    },
  },
  runtime: { onMessage: { addListener: () => undefined } },
});

vi.stubGlobal('fetch', async (input: string | URL) => {
  const url = String(input);
  calls.push(url);
  if (url.includes('api.coingecko.com/api/v3/coins/list')) {
    return Response.json([
      { id: 'bitcoin', platforms: {} },
      { id: 'umbra', platforms: { solana: UMBRA } },
      { id: 'ore', platforms: { solana: ORE } },
      { id: 'jupiter-exchange-solana', platforms: { solana: JUP } },
      { id: 'retired', platforms: { solana: 'Retired111' } },
      { id: 'some-solana-coin', platforms: { solana: 'Other111' } },
    ]);
  }
  if (url.includes('api.coingecko.com/api/v3/coins/umbra?')) {
    return Response.json({
      image: { large: 'https://coin-images.coingecko.com/coins/images/69818/large/UMBRA-200.png' },
    });
  }
  if (url.includes('api.coingecko.com/api/v3/coins/elsewhere?')) {
    return Response.json({ image: { large: 'https://example.com/icon.png' } });
  }
  if (url.includes('01resolved.com/api/ownership-coins')) {
    return Response.json({
      data: [
        { organizationSlug: 'umbra', baseMint: UMBRA, title: 'Umbra', tokenSymbol: 'UMBRA', holdersCount: '6454' },
      ],
    });
  }
  if (trackedList && url.includes('01resolved.com/api/tracked-assets')) {
    return Response.json([
      {
        slug: 'jupiter',
        chain: 'solana',
        mint: JUP,
        name: 'Jupiter',
        symbol: 'JUP',
        enabled: true,
        imageUrl: 'https://coin-images.coingecko.com/coins/images/34188/large/jup.png?1704266489',
      },
      { slug: 'ore', chain: 'solana', mint: ORE, name: 'Ore', symbol: 'ORE', enabled: true, imageUrl: null },
      { slug: 'retired', chain: 'solana', mint: 'Retired111', name: 'Retired', symbol: 'OLD', enabled: false },
    ]);
  }
  return new Response('not found', { status: 404 });
});

const { match } = await import('../src/background/index');

describe('matching a CoinGecko coin to 01Resolved', () => {
  beforeEach(() => {
    store.clear();
    calls.length = 0;
    trackedList = true;
  });

  it('matches by Solana mint', async () => {
    expect(await match('umbra')).toEqual({
      cgId: 'umbra',
      slug: 'umbra',
      kind: 'ownership',
      name: 'Umbra',
      symbol: 'UMBRA',
      mint: UMBRA,
    });
  });

  it('matches a buyback token from the list 01Resolved serves, with its icon', async () => {
    expect(await match('jupiter-exchange-solana')).toEqual({
      cgId: 'jupiter-exchange-solana',
      slug: 'jupiter',
      kind: 'tracked',
      name: 'Jupiter',
      symbol: 'JUP',
      mint: JUP,
      icon: 'https://coin-images.coingecko.com/coins/images/34188/large/jup.png?1704266489',
    });
    expect((await match('ore'))?.kind).toBe('tracked');
  });

  it('leaves out a buyback token the site has switched off', async () => {
    expect(await match('retired')).toBeNull();
  });

  it('falls back to the built-in buyback tokens when the list cannot be read', async () => {
    trackedList = false;
    expect((await match('ore'))?.kind).toBe('tracked');
    expect(await match('jupiter-exchange-solana')).toBeNull();
  });

  it('never calls 01Resolved for a coin that is not on Solana', async () => {
    expect(await match('bitcoin')).toBeNull();
    expect(calls.some((u) => u.includes('01resolved'))).toBe(false);
  });

  it('returns null for a Solana coin 01Resolved does not cover', async () => {
    expect(await match('some-solana-coin')).toBeNull();
  });

  it('reads the CoinGecko list once a day, not per page', async () => {
    await match('umbra');
    await match('bitcoin');
    await match('umbra');
    expect(calls.filter((u) => u.includes('coins/list'))).toHaveLength(1);
  });
});

describe("a coin's own icon from CoinGecko", () => {
  it('is the icon on the CoinGecko image CDN', async () =>
    expect(await coinIcon('umbra')).toBe('https://coin-images.coingecko.com/coins/images/69818/large/UMBRA-200.png'));

  it('is null for an icon on any other host', async () => expect(await coinIcon('elsewhere')).toBeNull());
});

describe('coin page paths', () => {
  it.each([
    ['/en/coins/umbra', 'umbra'],
    ['/coins/bitcoin', 'bitcoin'],
    ['/zh-tw/coins/jupiter-exchange-solana/', 'jupiter-exchange-solana'],
    ['/en/coins/umbra/historical_data', null],
    ['/en', null],
    ['/en/categories/solana', null],
  ])('%s -> %s', (path, id) => expect(coinIdFromPath(path)).toBe(id));
});

describe('01Resolved responses', () => {
  it('adds up categories with the same name', () => {
    const months = toMonths(
      [
        {
          period: '2026-07-01',
          revenue: '3.3',
          details: [
            { source: 'Protocol fees', revenue: '1.1' },
            { source: ' Protocol fees ', revenue: '2.2' },
          ],
        },
      ],
      'revenue',
    );
    expect(months).toEqual([{ month: '2026-07', total: '3.3', details: { 'Protocol fees': '3.3' } }]);
  });

  it("uses the project's own metric names", () => {
    expect(metricLabel('umbra', 'value_held_usd')).toBe('Total Value Shielded');
    expect(metricLabel('umbra', 'daily_active_users')).toBe('Daily Active Users');
    expect(metricLabel('anything', 'brand_new_metric')).toBe('Brand New Metric');
  });

  it('runs operating figures through yesterday (UTC)', () => {
    expect(yesterdayUtc(new Date('2026-12-12T00:30:00Z'))).toBe('2026-12-11');
  });

  it('keys fixtures without dates', () => {
    const url = new URL('https://www.01resolved.com/api/growth-feed?slug=umbra&from=2020-01-01&to=2026-12-11');
    expect(fixtureKey(url)).toBe('growth-feed__slug_umbra');
  });
});
