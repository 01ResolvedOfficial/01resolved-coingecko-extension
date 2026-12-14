import { afterEach, describe, expect, it, vi } from 'vitest';
import { buybacksAnnualized } from '../src/adapters/resolved';
import { type Allowance, type Runway, toAllocation, treasury } from '../src/adapters/treasury';
import { formatAmount, formatMonths, formatShare, formatUsd } from '../src/ui/format';
import { allowanceRows, runwayRows, share, snapshotUtc } from '../src/ui/TreasuryTab';

// Cut from www.01resolved.com responses for Umbra. Expected strings are what the site shows for the same values.
const UMBRA_ALLOCATION = {
  totalValue: '1816442.26104078896946670348488',
  categories: [
    {
      name: 'Main',
      value: '1295108.05745301653532724961928',
      accountCount: 3,
      tokens: [
        { symbol: 'USDC', amount: '995203.789098', value: '995023.4455776572611227513432' },
        { symbol: 'USDv', amount: '300000', value: '299991.01775438796' },
        { symbol: 'SOL', amount: '1.609784802', value: '93.41581206006' },
        { symbol: 'ANTHROPIC', amount: '0.002235112', value: '0.17830891125420449827608' },
      ],
    },
    {
      name: 'LP Positions',
      value: '521334.2035877724341394538656',
      accountCount: 1,
      tokens: [
        { symbol: 'USDC', amount: '521428.154584', value: '521333.6652040020341394538656' },
        { symbol: 'SOL', amount: '0.00927768', value: '0.5383837704' },
      ],
    },
  ],
};

const UMBRA_RUNWAY: Runway = {
  snapshotAt: '2026-12-13T08:00:17.996Z',
  monthlySpendLimitUsd: '150000.00000000',
  nonNativeTreasuryValueUsd: '1295225.21390205',
  nonNativeLpValueUsd: '521428.69445220',
  runwayExcludingLpMonths: '8.634834759346991096',
  runwayIncludingLpMonths: '12.111026055694985762',
};

const UMBRA_ALLOWANCE: Allowance = {
  status: 'ok',
  tokenSymbol: 'USDC',
  amount: '150000',
  drawn: '130100',
  drawnUsd: '130100',
  periodStart: '2026-11-26T16:48:25.000Z',
  nextRenewalAt: '2026-12-26T16:48:25.000Z',
};

describe('Asset Breakdown', () => {
  const allocation = toAllocation(UMBRA_ALLOCATION)!;
  const [main, lp] = allocation.categories as [
    (typeof allocation.categories)[number],
    (typeof allocation.categories)[number],
  ];

  it('shows the Treasury Allocation and each category with its share of it', () => {
    expect(formatUsd(allocation.total)).toBe('$1.81M');
    expect(formatUsd(main.value)).toBe('$1.29M');
    expect(formatShare(share(main.value, allocation.total), 'round')).toBe('71.3%');
    expect(formatUsd(lp.value)).toBe('$521.33K');
    expect(formatShare(share(lp.value, allocation.total), 'round')).toBe('28.7%');
  });

  it('lists each token with its amount, value and share of its category, cut to two decimals', () => {
    const line = (category: typeof main) =>
      category.tokens.map(
        (t) =>
          `${formatAmount(t.amount)} ${t.symbol} | ${formatUsd(t.value)} (${formatShare(share(t.value, category.value), 'floor')})`,
      );
    expect(line(main)).toEqual([
      '995.20K USDC | $995.02K (76.82%)',
      '300K USDv | $299.99K (23.16%)',
      '1.60 SOL | $93.41 (<0.01%)',
      '<0.01 ANTHROPIC | $0.17 (<0.01%)',
    ]);
    // 99.99989...% is cut, never rounded up to 100%.
    expect(line(lp)).toEqual(['521.42K USDC | $521.33K (99.99%)', '<0.01 SOL | $0.53 (<0.01%)']);
  });

  it('is left out without a positive total or any category', () => {
    expect(toAllocation({ totalValue: '0', categories: UMBRA_ALLOCATION.categories })).toBeNull();
    expect(toAllocation({ totalValue: null, categories: null })).toBeNull();
    expect(toAllocation({ totalValue: '10', categories: [] })).toBeNull();
    expect(toAllocation({ totalValue: '10', categories: [{ name: 'Main', value: '10', accountCount: 1 }] })).toEqual({
      total: '10',
      categories: [{ name: 'Main', value: '10', accountCount: 1, tokens: [] }],
    });
  });

  it('computes shares in floating point like the site, and zero without a total', () => {
    expect(share('1', '3')).toBe((1 / 3) * 100);
    expect(share('5', '0')).toBe(0);
    expect(formatShare(0, 'round')).toBe('<0.01%');
    expect(formatShare(12.345, 'round')).toBe('12.35%');
    expect(formatShare(12.345, 'floor')).toBe('12.34%');
    expect(formatShare(50, 'floor')).toBe('50%');
  });
});

describe('Runway Breakdown', () => {
  it('lists the inputs and the runway range as the site does', () => {
    const { inputs, range } = runwayRows(UMBRA_RUNWAY, UMBRA_ALLOWANCE, 'UTC');
    expect(inputs).toEqual([
      ['Non-native treasury', '$1.29M'],
      ['Non-native LP value', '$521.42K'],
      ['Monthly allowance', '$150K'],
      ['Period started', 'Nov 26, 2026'],
      ['Renews', 'Dec 26, 2026'],
      ['Drawn this period', '$130.10K'],
    ]);
    // The low end rounds down and the high end up, as in the sidebar's 8–13 mo.
    expect(range).toEqual([
      ['Excludes non-native LP value', '8 mo'],
      ['Includes non-native LP value', '13 mo'],
    ]);
  });

  it("shows allowance dates in the reader's time zone", () => {
    expect(allowanceRows(UMBRA_ALLOWANCE, 'Asia/Singapore')[1]).toEqual(['Renews', 'Dec 27, 2026']);
  });

  it('covers one-time, unpriced and missing allowance windows', () => {
    const oneTime = { ...UMBRA_ALLOWANCE, nextRenewalAt: null, drawnUsd: null, drawn: '2500.5', tokenSymbol: 'SOLO' };
    expect(allowanceRows(oneTime, 'UTC').slice(1)).toEqual([
      ['Renews', 'Never (one-time)'],
      ['Drawn this period', '2.50K SOLO'],
    ]);
    expect(allowanceRows({ ...UMBRA_ALLOWANCE, status: 'not_applicable' }).map(([, v]) => v)).toEqual([
      'N/A',
      'N/A',
      'N/A',
    ]);
    expect(allowanceRows({ ...UMBRA_ALLOWANCE, amount: null })).toEqual([]);
    expect(allowanceRows(null)).toEqual([]);
  });

  it.each([
    ['1.792636272561141993', 'floor', '1 mo'],
    ['47.828369379057259853', 'ceil', '48 mo'],
    ['340.691967664399600000', 'floor', '340 mo'],
    ['617.511024695295600000', 'ceil', '618 mo'],
    ['36', 'ceil', '36 mo'],
    ['0.4', 'floor', '0 mo'],
    ['1234.5', 'floor', '1K mo'],
    ['1234.5', 'ceil', '2K mo'],
  ] as const)('formatMonths(%s, %s) -> %s', (value, mode, expected) =>
    expect(formatMonths(value, mode)).toBe(expected),
  );

  it('shows a missing or negative runway as unavailable', () => {
    expect(formatMonths(null, 'floor')).toBe('–');
    expect(formatMonths('-3', 'ceil')).toBe('–');
  });

  it('formats the snapshot time in UTC', () => {
    expect(snapshotUtc('2026-12-13T08:00:17.996Z')).toBe('Dec 13, 2026 08:00 UTC');
    expect(snapshotUtc('not a date')).toBe('');
  });
});

describe('reading the treasury', () => {
  afterEach(() => vi.unstubAllGlobals());

  const serve = (routes: Record<string, unknown>) =>
    vi.stubGlobal('fetch', async (input: string | URL) => {
      const url = new URL(String(input));
      const body = routes[url.pathname];
      if (typeof body === 'number') return new Response('error', { status: body });
      return body === undefined ? new Response('not found', { status: 404 }) : Response.json({ data: body });
    });

  it('combines the NAV card, Asset Breakdown and Runway Breakdown', async () => {
    serve({
      '/api/dao/treasury/overview': { nav: '1816653.90835425', allowance: UMBRA_ALLOWANCE },
      '/api/dao/list-asset-allocation-breakdown': UMBRA_ALLOCATION,
      '/api/dao/treasury/runway-breakdown': UMBRA_RUNWAY,
    });
    const data = await treasury('umbra');
    expect(data?.nav).toBe('1816653.90835425');
    expect(formatUsd(data!.nav, 'half-up', true)).toBe('$1.82M');
    expect(data?.allocation?.categories.map((c) => c.name)).toEqual(['Main', 'LP Positions']);
    expect(data?.runway?.monthlySpendLimitUsd).toBe('150000.00000000');
    expect(data?.allowance?.drawnUsd).toBe('130100');
  });

  it('leaves out a breakdown that cannot be read, and the whole treasury without a NAV', async () => {
    serve({ '/api/dao/treasury/overview': { nav: '30875.55' } });
    expect(await treasury('umbra')).toEqual({ nav: '30875.55', allowance: null, allocation: null, runway: null });
    serve({ '/api/dao/treasury/overview': { nav: null } });
    expect(await treasury('umbra')).toBeNull();
    serve({});
    await expect(treasury('umbra')).rejects.toThrow('01Resolved 404');
  });

  it('fails on a runway outage so the last good answer is kept, and loses only the block on a failed breakdown', async () => {
    serve({ '/api/dao/treasury/overview': { nav: '30875.55' }, '/api/dao/treasury/runway-breakdown': 429 });
    await expect(treasury('umbra')).rejects.toThrow('01Resolved 429');
    serve({ '/api/dao/treasury/overview': { nav: '30875.55' }, '/api/dao/treasury/runway-breakdown': 400 });
    expect(await treasury('umbra')).toMatchObject({ nav: '30875.55', runway: null });
    // A failed Asset Breakdown read never holds back the NAV: only that block is left out (or, through the
    // service worker's cache, the last good breakdown is used).
    serve({ '/api/dao/treasury/overview': { nav: '30875.55' }, '/api/dao/list-asset-allocation-breakdown': 400 });
    expect(await treasury('umbra')).toMatchObject({ nav: '30875.55', allocation: null });
    expect(await treasury('umbra', async () => ({ total: '1', categories: [] }))).toMatchObject({
      allocation: { total: '1' },
    });
  });
});

describe('buybacksAnnualized', () => {
  it('counts what is bought and held (Jupiter: $26.87M on the homepage table)', () =>
    expect(buybacksAnnualized([{ treatment: 'controlled', annualizedUsd: '26874934.99' }])).toBe('26874934.99'));

  it('counts what is delivered and leaves out set-aside liquidity, fees and new supply (ORE)', () =>
    expect(
      buybacksAnnualized([
        { treatment: 'delivered', annualizedUsd: '27223942.36' },
        { treatment: 'delivered', annualizedUsd: '3024882.48' },
        { treatment: 'controlled', annualizedUsd: '3228620.26', setAside: true },
        { treatment: 'excluded', annualizedUsd: '4320009.70' },
        { treatment: 'new_supply', annualizedUsd: '-39745299.54' },
      ]),
    ).toBe('30248824.84'));

  it('is null with nothing to count', () => expect(buybacksAnnualized([])).toBeNull());
});
