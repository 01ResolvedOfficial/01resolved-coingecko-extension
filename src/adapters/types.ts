/** A CoinGecko coin that 01Resolved tracks. */
export interface Match {
  cgId: string;
  slug: string;
  /** `ownership`: a coin with a treasury its holders own (NAV applies). `tracked`: no claimable treasury. */
  kind: 'ownership' | 'tracked';
  name: string;
  symbol: string;
  mint: string;
}

/** Point in time: `t` in epoch milliseconds. */
export interface Point {
  t: number;
  v: number;
}

/** Figures are the API's exact decimal strings, so they format the same way as on the 01Resolved site. */
export interface Fundamentals {
  navUsd: string | null;
  navPerToken: string | null;
  /** Percent units: "32.45" is +32.45%. */
  premiumPct: string | null;
  runwayMonths: { min: string | null; max: string | null } | null;
  holders: number | null;
}

/** One daily observation, exactly as the API sends it (decimal string values). */
export interface Observation {
  date: string;
  value: string;
  methodologyVersion: string;
}

export interface GrowthMetric {
  id: string;
  /** The project's own name for the metric, as the 01Resolved site shows it. */
  label: string;
  unit: 'USD' | 'count';
  semantics: 'flow' | 'stock' | 'interval_unique';
  definition: string;
  latest: Observation | null;
  /** Oldest first. */
  observations: Observation[];
}

export interface Growth {
  /** The last completed UTC day the figures run through (`YYYY-MM-DD`). */
  asOf: string;
  metrics: GrowthMetric[];
}

export interface MonthRow {
  /** `YYYY-MM`. */
  month: string;
  /** Decimal string. */
  total: string;
  /** Category name (as the API names it) to a decimal string amount. */
  details: Record<string, string>;
}

/** One published flow (revenue or expenses). Null when 01Resolved does not publish it for the coin. */
export interface Flow {
  months: MonthRow[];
  allTime: string | null;
  /** First day the all-time total covers, for coins whose history starts after launch (`YYYY-MM-DD`). */
  since: string | null;
}

export interface Financials {
  revenue: Flow | null;
  expenses: Flow | null;
}

export type NavRange = '1D' | '1W' | '1M' | '3M' | 'ALL';

/** Messages the content script and popup send to the service worker. */
export type Request =
  | { type: 'match'; cgId: string }
  | { type: 'fundamentals'; match: Match }
  | { type: 'nav'; slug: string; range: NavRange }
  | { type: 'price'; cgId: string; days: string }
  | { type: 'growth'; slug: string }
  | { type: 'financials'; match: Match }
  | { type: 'governance'; slug: string }
  | { type: 'treasury'; slug: string };

export type Response<T> = { ok: true; data: T } | { ok: false; error: string };
