// Reads 01Resolved figures from the same public routes www.01resolved.com uses in the browser. Paths, parameters
// and fields follow the website exactly; nothing here computes a figure the website does not.
import { add, dec, toPlain } from '../ui/decimal';
import { fixtureKey } from './fixture-key';
import type { Flow, Fundamentals, Growth, GrowthMetric, Match, MonthRow, NavRange, Observation, Point } from './types';

export const SITE = 'https://www.01resolved.com';

/** The coin's page on 01Resolved. */
export const projectUrl = (slug: string): string => `${SITE}/${encodeURIComponent(slug)}/overview`;

/** Sent with every request so the site can tell the extension's traffic apart. */
export const CLIENT_HEADER = { 'x-01r-client': 'coingecko-extension' };

export async function getJson<T>(
  path: string,
  params: Record<string, string> = {},
  init: RequestInit = {},
): Promise<T> {
  const url = new URL(path, SITE);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  if (__FIXTURES__) {
    const response = await fetch(chrome.runtime.getURL(`fixtures/${fixtureKey(url)}.json`));
    if (!response.ok) throw new Error(`No fixture for ${url.pathname}${url.search}`);
    return (await response.json()) as T;
  }
  const response = await fetch(url, { ...init, headers: { accept: 'application/json', ...CLIENT_HEADER } });
  if (!response.ok) throw new Error(`01Resolved ${response.status} ${url.pathname}`);
  return (await response.json()) as T;
}

interface Envelope<T> {
  data: T;
}

/**
 * Coins without a claimable treasury that 01Resolved tracks outside the ownership coin directory. NAV, premium and
 * runway do not apply to them. shortcut: fixed list until 01Resolved serves a directory of tracked assets; read
 * it from the API then.
 */
export const TRACKED_ASSETS: Omit<Match, 'cgId'>[] = [
  { slug: 'ore', kind: 'tracked', name: 'ORE', symbol: 'ORE', mint: 'oreoU2P8bN6jkk3jbaiVxYnG1dCXcYxwhwyK9jSybcp' },
  {
    slug: 'metaplex',
    kind: 'tracked',
    name: 'Metaplex',
    symbol: 'MPLX',
    mint: 'METAewgxyPbgwsseH8T16a39CQ5VyVxZi9zXiDPY18m',
  },
  {
    slug: 'raydium',
    kind: 'tracked',
    name: 'Raydium',
    symbol: 'RAY',
    mint: '4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R',
  },
];

/** Projects whose revenue and expense figures 01Resolved publishes (its own coverage list). */
const REVENUE_COVERAGE = new Set(['metadao', 'laso-finance', 'p2p-protocol', 'umbra', 'ore', 'metaplex', 'raydium']);
const EXPENSE_COVERAGE = new Set(['umbra']);

export type DirectoryEntry = Omit<Match, 'cgId'> & { holders: number | null };

interface OwnershipCoinRow {
  organizationSlug: string;
  baseMint: string | null;
  title?: string;
  tokenName?: string;
  tokenSymbol?: string;
  holdersCount?: string | null;
}

/** Every coin 01Resolved covers, keyed by Solana mint. */
export async function directory(): Promise<Record<string, DirectoryEntry>> {
  const body = await getJson<Envelope<OwnershipCoinRow[]>>('/api/ownership-coins');
  const out: Record<string, DirectoryEntry> = {};
  for (const row of body.data ?? []) {
    if (!row.baseMint || !row.organizationSlug) continue;
    const holders = row.holdersCount == null || row.holdersCount === '' ? null : Number(row.holdersCount);
    out[row.baseMint] = {
      slug: row.organizationSlug,
      kind: 'ownership',
      name: row.title || row.tokenName || row.organizationSlug,
      symbol: row.tokenSymbol ?? '',
      mint: row.baseMint,
      holders: Number.isFinite(holders) ? holders : null,
    };
  }
  for (const asset of TRACKED_ASSETS) out[asset.mint] ??= { ...asset, holders: null };
  return out;
}

interface TreasuryOverview {
  nav: string | null;
  navPerAdjustedShare: string | null;
  spotPremiumDiscountToNav: string | null;
  monthsOfRunway: { min: string | null; max: string | null } | null;
}

interface HoldersPage {
  meta: { totalItems?: number; holderView?: { totalHolders?: number } | null };
}

/** Sidebar figures. Holders is the count the 01Resolved Holders tab shows (every holding wallet). */
export async function fundamentals(match: Match, directoryHolders: number | null): Promise<Fundamentals> {
  const holders = async () => {
    if (directoryHolders !== null) return directoryHolders;
    const page = await getJson<HoldersPage>('/api/project-overview/token-holders', {
      baseMint: match.mint,
      page: '1',
      limit: '1',
      supplyBasis: 'total',
    });
    return page.meta.holderView?.totalHolders ?? page.meta.totalItems ?? null;
  };
  if (match.kind === 'tracked') {
    return { navUsd: null, navPerToken: null, premiumPct: null, runwayMonths: null, holders: await holders() };
  }
  const [treasury, count] = await Promise.all([
    getJson<Envelope<TreasuryOverview>>('/api/dao/treasury/overview', { slug: match.slug, entityType: 'DAO' }),
    holders(),
  ]);
  const t = treasury.data;
  return {
    navUsd: t.nav ?? null,
    navPerToken: t.navPerAdjustedShare ?? null,
    premiumPct: t.spotPremiumDiscountToNav ?? null,
    runwayMonths: t.monthsOfRunway ?? null,
    holders: count,
  };
}

interface NavChart {
  historical: { timestamp: string; navAs: string | null }[];
}

/**
 * NAV per token over time. Everyone gets 1D, 1W, 1M and 3M. ALL is served only to signed-in visitors, so that one
 * request lets the browser attach the visitor's own 01Resolved sign-in, if any; every other request goes without it.
 */
export async function navHistory(slug: string, range: NavRange): Promise<Point[]> {
  const init: RequestInit = range === 'ALL' ? { credentials: 'include' } : { credentials: 'omit' };
  const body = await getJson<Envelope<NavChart>>('/api/dao/treasury/nav-as-chart', { slug, range }, init);
  return (body.data.historical ?? [])
    .map((p) => ({ t: Date.parse(p.timestamp), v: p.navAs == null ? Number.NaN : Number(p.navAs) }))
    .filter((p) => Number.isFinite(p.t) && Number.isFinite(p.v))
    .sort((a, b) => a.t - b.t);
}

/** Generic metric names, used when a project has not named a metric itself. */
const METRIC_LABELS: Record<string, string> = {
  new_users: 'New Users',
  daily_active_users: 'Daily Active Users',
  active_customers: 'Active Customers',
  total_users: 'Total Users',
  funded_accounts: 'Funded Accounts',
  app_downloads: 'App Downloads',
  transactions: 'Transactions',
  protocol_volume_usd: 'Protocol Volume',
  value_held_usd: 'Value Held',
  net_inflows_usd: 'Net Inflows',
  supplied_assets_usd: 'Supplied Assets',
  outstanding_borrows_usd: 'Outstanding Borrows',
  stablecoin_supply_usd: 'Stablecoin Supply',
  stablecoin_mint_volume_usd: 'Stablecoin Minted',
  stablecoin_redemption_volume_usd: 'Stablecoin Redemptions',
  yield_earned_usd: 'Yield Earned',
  staked_tokens_usd: 'Staked Tokens',
  unclaimed_rewards_usd: 'Unclaimed Rewards',
  assets_created: 'Assets Created',
  nfts_minted: 'NFTs Minted',
  successful_launches: 'Successful Launches',
  pools_created: 'Pools Created',
};

/**
 * Each project's own names for its metrics, as its 01Resolved page shows them. shortcut: copied from the 01Resolved website;
 * update when a project renames a metric or 01Resolved serves the names.
 */
const PROJECT_METRIC_LABELS: Record<string, Record<string, string>> = {
  lfown: {
    transactions: 'Trades',
    protocol_volume_usd: 'Trading volume',
    daily_active_users: 'Active traders',
    new_users: 'New traders',
  },
  raydium: {
    protocol_volume_usd: 'Swap Volume',
    value_held_usd: 'Value in Pools',
    pools_created: 'Pools Created',
    successful_launches: 'Graduated Tokens',
  },
  metaplex: {
    assets_created: 'Assets Created',
    nfts_minted: 'Core NFTs Minted',
    successful_launches: 'Graduated Tokens',
  },
  metadao: {
    value_held_usd: 'Total Treasury Value',
    net_inflows_usd: 'Funds Accepted',
    protocol_volume_usd: 'Decision Market Volume',
    new_users: 'New ICO Contributors',
  },
  ore: {
    protocol_volume_usd: 'SOL Deployed',
    daily_active_users: 'Active Miners',
    staked_tokens_usd: 'Staked ORE',
    unclaimed_rewards_usd: 'Unclaimed ORE',
    funded_accounts: 'Stakers',
    value_held_usd: 'Staked ORE',
  },
  'rip-cars': {
    new_users: 'First-time buyers',
    daily_active_users: 'Daily buyers',
    protocol_volume_usd: 'Pack sales',
    transactions: 'Pack purchases',
  },
  umbra: {
    value_held_usd: 'Total Value Shielded',
    protocol_volume_usd: 'Shielding Volume',
    net_inflows_usd: 'Net Shielding Inflows',
  },
};

export const metricLabel = (slug: string, metricId: string): string =>
  PROJECT_METRIC_LABELS[slug]?.[metricId] ??
  METRIC_LABELS[metricId] ??
  metricId.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

interface GrowthFeedBody {
  data: {
    status: 'no_source' | 'no_observations' | 'available';
    metrics: {
      metricId: string;
      unit: 'USD' | 'count';
      semantics: GrowthMetric['semantics'];
      definition: string;
      latest: Observation | null;
      observations: Observation[];
    }[];
  };
}

/** Yesterday in UTC: operating figures run through the last completed day. */
export const yesterdayUtc = (now: Date = new Date()): string =>
  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 1)).toISOString().slice(0, 10);

/** Operating metrics, full history in one call, as the project Overview requests it. Null when there are none. */
export async function growth(slug: string, now: Date = new Date()): Promise<Growth | null> {
  const asOf = yesterdayUtc(now);
  const body = await getJson<GrowthFeedBody>('/api/growth-feed', { slug, from: '2020-01-01', to: asOf });
  if (body.data.status !== 'available' || !body.data.metrics.length) return null;
  return {
    asOf,
    metrics: body.data.metrics.map((m) => ({
      id: m.metricId,
      label: metricLabel(slug, m.metricId),
      unit: m.unit,
      semantics: m.semantics,
      definition: m.definition,
      latest: m.latest,
      observations: [...m.observations].sort((a, b) => a.date.localeCompare(b.date)),
    })),
  };
}

interface FlowRow {
  period: string;
  details: { source?: string; revenue?: string; expense?: string }[];
  revenue?: string;
  expense?: string;
}

const HISTORY_START = '2024-01-01 00:00:00';

/** Last day of the current UTC month, as the site's range end. */
const monthEnd = (now: Date) =>
  `${new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).toISOString().slice(0, 10)} 23:59:59`;

/** Monthly rows with per-category amounts. Categories with the same name are added up, as the site does. */
export function toMonths(rows: FlowRow[], key: 'revenue' | 'expense'): MonthRow[] {
  return rows.map((row) => {
    const details: Record<string, string> = {};
    for (const detail of row.details ?? []) {
      const name = detail.source?.trim() || (key === 'revenue' ? 'Revenue' : 'Expenses');
      const amount = detail[key] ?? '0';
      const previous = details[name];
      details[name] = previous === undefined ? amount : toPlain(add(dec(previous), dec(amount)));
    }
    return { month: row.period.slice(0, 7), total: row[key] ?? '0', details };
  });
}

/** Monthly revenue and expenses with all-time totals, for the flows 01Resolved publishes for this coin. */
export async function financials(
  match: Match,
  now: Date = new Date(),
): Promise<{ revenue: Flow | null; expenses: Flow | null }> {
  const tracked = match.kind === 'tracked';
  const range = { interval: 'month', startDate: HISTORY_START, endDate: monthEnd(now) };
  const flow = async (key: 'revenue' | 'expense'): Promise<Flow> => {
    const plural = key === 'revenue' ? 'revenues' : 'expenses';
    const [rows, total] = await Promise.all(
      tracked
        ? [
            getJson<Envelope<FlowRow[]>>(`/api/tracked-assets/${encodeURIComponent(match.slug)}/${plural}`, range),
            getJson<Envelope<Record<string, string | null>>>(
              `/api/tracked-assets/${encodeURIComponent(match.slug)}/total-${key}`,
            ),
          ]
        : [
            getJson<Envelope<FlowRow[]>>(`/api/dao/${plural}`, { slug: match.slug, ...range, entityType: 'DAO' }),
            getJson<Envelope<Record<string, string | null>>>(`/api/dao/total-${key}`, {
              slug: match.slug,
              entityType: 'DAO',
            }),
          ],
    );
    const allTime = total.data[key === 'revenue' ? 'totalRevenue' : 'totalExpense'] ?? null;
    return { months: toMonths(rows.data ?? [], key), allTime, since: total.data.since ?? null };
  };
  const [revenue, expenses] = await Promise.all([
    REVENUE_COVERAGE.has(match.slug) ? flow('revenue') : null,
    EXPENSE_COVERAGE.has(match.slug) ? flow('expense') : null,
  ]);
  return { revenue, expenses };
}
