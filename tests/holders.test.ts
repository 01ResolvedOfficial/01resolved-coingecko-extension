import { afterEach, describe, expect, it, vi } from 'vitest';
import { holders, holderValue, registryNames, walletName } from '../src/adapters/holders';
import type { Holders, Match } from '../src/adapters/types';
import { formatPercent } from '../src/ui/format';
import { holderTiles, shortAddress, showingLine, top10Share } from '../src/ui/HoldersTab';

const UMBRA: Match = {
  cgId: 'umbra',
  slug: 'umbra',
  kind: 'ownership',
  name: 'Umbra',
  symbol: 'UMBRA',
  mint: 'PRVT6TB7uss3FrUd2D9xs2zqDBsa3GbMJMwCQsgmeta',
};
const ORE: Match = {
  cgId: 'ore',
  slug: 'ore',
  kind: 'tracked',
  name: 'ORE',
  symbol: 'ORE',
  mint: 'oreoU2P8bN6jkk3jbaiVxYnG1dCXcYxwhwyK9jSybcp',
};

// Umbra's first page on the adjusted basis (13 Dec 2026), as the site's Holders tab lists it.
const UMBRA_SHARES = [
  '6.30807100',
  '5.67861489',
  '5.54412839',
  '3.95860151',
  '3.72642974',
  '3.35052080',
  '2.83867310',
  '2.63286175',
  '2.09176940',
  '2.03470675',
];
const umbraRows = UMBRA_SHARES.map((share, i) => ({ rank: i + 1, share }));

describe('Holders tab figures', () => {
  it('adds up the top ten shares as the site does (Umbra shows 38.16%)', () => {
    expect(formatPercent(top10Share(umbraRows, 6449) ?? '')).toBe('38.16%');
  });

  it('adds in floating point, so a cut lands where the site cuts', () => {
    const sum = top10Share(
      [
        { rank: 1, share: '0.7' },
        { rank: 2, share: '0.1' },
      ],
      2,
    );
    expect(formatPercent(sum ?? '')).toBe('0.79%');
  });

  it('gives no figure for a page that is not ranks 1 to 10', () => {
    expect(top10Share(umbraRows.slice(1), 6449)).toBeNull();
    expect(top10Share(umbraRows.slice(0, 9), 6449)).toBeNull();
    expect(top10Share([...umbraRows.slice(0, 9), { rank: 10, share: null }], 6449)).toBeNull();
    expect(top10Share(umbraRows, null)).toBeNull();
  });

  it('shows the tiles that have a figure', () => {
    const data: Holders = {
      basis: 'effective',
      count: 6452,
      listed: 6449,
      adjusted: { supply: '10568317.978644', holders: 6449 },
      showValue: true,
      rows: umbraRows.map((row) => ({ ...row, owner: 'x', name: null, amount: '1', valueUsd: null, pool: false })),
    };
    expect(holderTiles(data)).toEqual([
      ['Holders', '6,452'],
      ['Top 10 Wallets', '38.16%'],
      ['Adjusted Supply', '10.56M'],
    ]);
    expect(holderTiles({ ...data, basis: 'total', adjusted: null })).toEqual([['Holders', '6,452']]);
  });

  it('writes addresses and the table line as the site does', () => {
    expect(shortAddress('7qRUKe5B663FVyMij1LAtpH51JvyzWwavTRqwMAD2G24')).toBe('7qRU...2G24');
    expect(showingLine(10, 6449)).toBe('Showing 1-10 of 6,449 Holders');
    expect(showingLine(1, 1)).toBe('Showing 1-1 of 1 Holder');
  });
});

describe('holder names', () => {
  const registry = registryNames([
    {
      group: { key: 'active' },
      accounts: [
        { address: 'A1', name: 'DAO Main', chain: 'solana' },
        { address: 'A1', name: 'Buyback Vault', chain: 'Solana' },
        { address: 'A2', name: 'Bridge', chain: 'ethereum' },
      ],
    },
    { group: { key: 'legacy' }, accounts: [{ address: 'A3', name: 'Old AMM', chain: 'solana' }] },
  ]);

  it('reads active Solana accounts only, several names joined', () => {
    expect([...registry]).toEqual([['A1', 'Buyback Vault / DAO Main']]);
  });

  it('puts curated names first, then the project registry, then shared identities', () => {
    const identities = new Map([
      ['GaDZnWYk7BDpGcRiEUTevfrzi7RrMwCE1JH7wjLezhqn', 'Theia'],
      ['A1', 'Shared name'],
      ['B1', null],
    ]);
    expect(walletName('GaDZnWYk7BDpGcRiEUTevfrzi7RrMwCE1JH7wjLezhqn', identities, registry)).toBe('Theia Research');
    expect(walletName('A1', identities, registry)).toBe('Buyback Vault / DAO Main');
    expect(walletName('A1', identities, new Map())).toBe('Shared name');
    expect(walletName('A1', new Map(), registry)).toBe('Buyback Vault / DAO Main');
    expect(walletName('B1', identities, registry)).toBeNull();
  });

  it('values a balance at the snapshot price exactly', () => {
    expect(holderValue('546890', '0.22767399237517572')).toBe('124512.6296900598495108');
    expect(holderValue('1', null)).toBeNull();
    expect(holderValue('1', '0')).toBeNull();
  });
});

describe('reading holders', () => {
  const calls: string[] = [];
  afterEach(() => {
    vi.unstubAllGlobals();
    calls.length = 0;
  });
  const serve = (routes: Record<string, unknown>) =>
    vi.stubGlobal('fetch', async (input: string | URL) => {
      const url = new URL(String(input));
      calls.push(`${url.pathname}?${url.searchParams.get('supplyBasis') ?? ''}`);
      const key = Object.keys(routes).find((k) => `${url.pathname}?${url.search}`.includes(k));
      const body = key ? routes[key] : undefined;
      return body === undefined ? new Response('', { status: 400 }) : Response.json(body);
    });

  const view = {
    basis: 'effective',
    status: 'available',
    effectiveSupply: '10568317.978644',
    priceUsd: '0.22767399237517572',
    totalHolders: 6452,
    eligibleHolders: 6449,
  };

  it('lists the adjusted view with names, as the site does by default', async () => {
    serve({
      'supplyBasis=effective': {
        meta: { totalItems: 6449, holderView: view },
        data: [
          {
            owner: '6awyHMshBGVjJ3ozdSJdyyDE1CTAXUwrpNMaRGMsb4sf',
            balance: '585921.117272',
            eligibleBalance: '585921.117272',
            rank: 1,
            percentageOfTotalSupply: '2.14274996',
            percentageOfEffectiveSupply: '5.54412839',
            valueUsd: '133398.99998624',
            custody: 'wallet',
          },
          {
            owner: 'P00L',
            balance: '9',
            eligibleBalance: '8',
            rank: 2,
            percentageOfEffectiveSupply: '0.00000075',
            valueUsd: '1.82',
            custody: 'pool',
          },
        ],
      },
      'wallet-identities': { data: [{ address: 'P00L', displayName: 'Some Pool' }] },
      'account/grouped': { data: [] },
    });
    const data = await holders(UMBRA);
    expect(calls.filter((c) => c.includes('token-holders'))).toEqual(['/api/project-overview/token-holders?effective']);
    // An ownership coin's rows are named from the project registry only, as on the site.
    expect(calls.some((c) => c.includes('wallet-identities'))).toBe(false);
    expect(data).toMatchObject({ basis: 'effective', count: 6452, listed: 6449, showValue: true });
    expect(data?.adjusted).toEqual({ supply: '10568317.978644', holders: 6449 });
    expect(data?.rows).toEqual([
      {
        rank: 1,
        owner: '6awyHMshBGVjJ3ozdSJdyyDE1CTAXUwrpNMaRGMsb4sf',
        name: 'MetaDAO DAO Multisig',
        amount: '585921.117272',
        share: '5.54412839',
        valueUsd: '133398.99998624',
        pool: false,
      },
      { rank: 2, owner: 'P00L', name: null, amount: '8', share: '0.00000075', valueUsd: '1.82', pool: true },
    ]);
  });

  it('falls back to total supply, valued at the snapshot price, when the adjusted view is not ready', async () => {
    serve({
      'supplyBasis=effective': { meta: { totalItems: 6449, holderView: { ...view, status: 'unavailable' } }, data: [] },
      'supplyBasis=total': {
        meta: { totalItems: 6452, holderView: { ...view, status: 'unavailable' } },
        data: [{ owner: 'W1', balance: '546890', rank: 1, percentageOfTotalSupply: '2.00001074', valueUsd: null }],
      },
    });
    const data = await holders(UMBRA);
    expect(data).toMatchObject({ basis: 'total', count: 6452, listed: 6452, adjusted: null, showValue: true });
    expect(data?.rows[0]).toMatchObject({ amount: '546890', share: '2.00001074', valueUsd: '124512.6296900598495108' });
  });

  it('asks a tracked asset for total supply only, without a Value column when there is no price', async () => {
    serve({
      'supplyBasis=total': {
        meta: { totalItems: 32173, holderView: null },
        data: [{ owner: '45db2FSR4mcXdSVVZbKbwojU6uYDpMyhpEi7cC8nHaWG', balance: '145227.44907965288', rank: 1 }],
      },
      'wallet-identities': {
        data: [{ address: '45db2FSR4mcXdSVVZbKbwojU6uYDpMyhpEi7cC8nHaWG', displayName: 'ORE Treasury' }],
      },
    });
    const data = await holders(ORE);
    expect(calls.filter((c) => c.includes('token-holders'))).toEqual(['/api/project-overview/token-holders?total']);
    expect(data).toMatchObject({ basis: 'total', count: 32173, adjusted: null, showValue: false });
    expect(data?.rows[0]).toMatchObject({ name: 'ORE Treasury', share: null, valueUsd: null });
  });

  it('gives no tab to a coin with no ranked holders', async () => {
    serve({ 'supplyBasis=total': { meta: { totalItems: 0, holderView: null }, data: [] } });
    expect(await holders(ORE)).toBeNull();
  });
});
