// Treasury tab: the figures the 01Resolved Financials tab shows for an ownership coin's treasury (the Treasury
// card, the Asset Breakdown section and the Runway Breakdown pop-up), from the same public routes.
import { getJson } from './resolved';

interface Envelope<T> {
  data: T;
}

/** The on-chain spending allowance, as the Runway Breakdown lists it. */
export interface Allowance {
  /** `ok`: the window was read. `not_applicable`: the DAO has no allowance window (shown as N/A). */
  status: string;
  tokenSymbol: string | null;
  amount: string | null;
  drawn: string | null;
  drawnUsd: string | null;
  periodStart: string | null;
  /** Null for a one-time allowance. */
  nextRenewalAt: string | null;
}

export interface AllocationToken {
  symbol: string;
  amount: string;
  value: string;
}

export interface AllocationCategory {
  /** `Main`, `LP Positions`, `Custodial Accounts`, as the API names them. */
  name: string;
  value: string;
  accountCount: number;
  tokens: AllocationToken[];
}

export interface Runway {
  snapshotAt: string | null;
  monthlySpendLimitUsd: string | null;
  nonNativeTreasuryValueUsd: string | null;
  nonNativeLpValueUsd: string | null;
  runwayExcludingLpMonths: string | null;
  runwayIncludingLpMonths: string | null;
}

export interface Treasury {
  nav: string;
  allowance: Allowance | null;
  /** Treasury Allocation: every treasury account by category, with the tokens each category holds. */
  allocation: { total: string; categories: AllocationCategory[] } | null;
  runway: Runway | null;
}

interface OverviewBody {
  nav: string | null;
  allowance?: Allowance | null;
}

interface AllocationBody {
  totalValue: string | null;
  categories: (Omit<AllocationCategory, 'tokens'> & { tokens?: AllocationToken[] | null })[] | null;
}

/** Keeps the allocation the site would draw: a positive total and at least one category. */
export function toAllocation(body: AllocationBody): Treasury['allocation'] {
  const categories = (body.categories ?? []).map((c) => ({
    name: c.name,
    value: c.value,
    accountCount: c.accountCount ?? 0,
    tokens: c.tokens ?? [],
  }));
  if (!body.totalValue || !(Number(body.totalValue) > 0) || !categories.length) return null;
  return { total: body.totalValue, categories };
}

/**
 * A breakdown 01Resolved has not published is left out; any other failure throws, so the cache serves the last good
 * answer. Runway answers 400 when it has no NAV snapshot; the allocation route answers 400 for any failed read.
 */
const absentOn =
  (statuses: RegExp) =>
  (error: unknown): null => {
    if (statuses.test(String(error))) return null;
    throw error;
  };
const allocationMissing = absentOn(/^Error: 01Resolved 404 /);
const runwayMissing = absentOn(/^Error: 01Resolved (400|404) /);

/** The treasury of an ownership coin, or null when 01Resolved shows no NAV for it. */
export async function treasury(slug: string): Promise<Treasury | null> {
  // The NAV card is required; the breakdowns are extras that leave their block out when they cannot be read.
  const [overview, allocation, runway] = await Promise.all([
    getJson<Envelope<OverviewBody>>('/api/dao/treasury/overview', { slug, entityType: 'DAO' }),
    getJson<Envelope<AllocationBody>>('/api/dao/list-asset-allocation-breakdown', { slug, entityType: 'DAO' })
      .then((body) => toAllocation(body.data))
      .catch(allocationMissing),
    getJson<Envelope<Runway>>('/api/dao/treasury/runway-breakdown', { slug })
      .then((body) => body.data ?? null)
      .catch(runwayMissing),
  ]);
  const nav = overview.data?.nav;
  if (!nav) return null;
  return { nav, allowance: overview.data.allowance ?? null, allocation, runway };
}
