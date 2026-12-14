/** A CoinGecko coin that 01Resolved tracks. */
export interface Match {
  cgId: string;
  slug: string;
  /** `ownership`: a coin with a treasury its holders own (NAV applies). `tracked`: no claimable treasury. */
  kind: 'ownership' | 'tracked';
  name: string;
  symbol: string;
  mint: string;
  /** The coin's icon on CoinGecko's image CDN, when the directory has one. The popup asks CoinGecko otherwise. */
  icon?: string;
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
  /** Ownership coins: the Runway Breakdown's monthly allowance. Absent in older cached answers, as the two below. */
  monthlyAllowanceUsd?: string | null;
  /** Ownership coins: the directory's ICO Return (percent units). */
  icoReturnPct?: string | null;
  /** Buyback tokens: four columns of the homepage's Buyback Tokens table, over the same three months. */
  buyback?: Buyback | null;
}

export interface Buyback {
  /** Percent units. */
  yieldPct: string | null;
  supplyGrowthPct: string | null;
  netToHoldersPct: string | null;
  /** The table's Buybacks (Annualized). */
  buybacksAnnualizedUsd: string | null;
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

export type NavRange = '1D' | '1W' | '1M' | '3M';

/** One wallet in the holders table, with the figures of the supply basis the table shows. */
export interface HolderRow {
  rank: number | null;
  owner: string;
  /** The name the 01Resolved site shows for the wallet; null shows the short address. */
  name: string | null;
  /** Decimal string, in tokens. */
  amount: string;
  /** Percent units of adjusted or total supply, as `Holders.basis` says. */
  share: string | null;
  valueUsd: string | null;
  /** Held in a pool account, which can stand for many holders. */
  pool: boolean;
}

export interface Holders {
  /** `effective`: adjusted supply, the site's default view. `total`: total supply, when there is no adjusted view. */
  basis: 'effective' | 'total';
  /** Every holding wallet, as the Holders tile counts them. */
  count: number | null;
  /** Wallets the table ranks in all ("Showing 1-10 of N Holders"). */
  listed: number;
  /** Adjusted supply and the wallets that hold it; null without an adjusted view. */
  adjusted: { supply: string | null; holders: number | null } | null;
  /** The site hides the Value column when it has no price to value holdings with. */
  showValue: boolean;
  /** The top ten by rank. */
  rows: HolderRow[];
}

export type RightStatus = 'yes' | 'conditional' | 'none' | 'unreviewed';

/** One row of a published rights record, in the record's own words. */
export interface RightsRow {
  key: string;
  value: string;
  brief: string;
  /** The full statement. */
  sub: string;
  /** The reference, one part per link when split on `;`. */
  source: string;
  /** Source links (http or https only). */
  urls: string[];
  status?: RightStatus;
}

/** One node of the value flow map: a revenue source, or the account value lands in. */
export interface FlowNode {
  title: string;
  subtitle: string;
  detail: string;
}

/** The effect of a value path, as the site names them. */
export type EffectKind =
  | 'Held by treasury'
  | 'Bought on market'
  | 'Burned'
  | 'Distributed to holders'
  | 'Outside the treasury'
  | 'Other';

/** How the rule that moves value is set. */
export type FlowBasis = 'contract' | 'governance' | 'policy' | 'discretion' | 'unknown';

/** One path revenue takes from where it is earned to what it means for holders. */
export interface ValuePath {
  id: string;
  sourceId: string;
  /** The rule on the first arrow, out of the source. */
  rule: string;
  basis: FlowBasis;
  ruleDetail: string;
  /** Accounts the money passes through; each carries the rule on its own way out. */
  via: (FlowNode & { rule: string; basis: FlowBasis; ruleDetail: string })[];
  destination: FlowNode;
  effect: FlowNode;
  effectKind: EffectKind;
  state: 'reported' | 'planned';
  /** The remittance step (moving what arrived into the DAO), when the path has one. */
  remittance: {
    policy: string;
    cadence: string;
    /** Set when `cadence` is `other`. */
    cadenceNote?: string;
    amount: string;
    /** Percent, when `amount` is `share`. */
    share?: string;
    /** What has arrived so far, shown for an undocumented remittance. */
    arrived?: string;
    seen: boolean;
  } | null;
  evidence: string;
  evidenceUrl: string;
}

/** A coin's published rights record: what its holders get and who controls what. */
export interface Rights {
  headline: string;
  summary: string;
  holder: RightsRow[];
  control: RightsRow[];
  revenuePolicy: 'documented' | 'undocumented' | null;
  /** Review days (`YYYY-MM-DD`) of the rights and of the value paths. */
  ownReviewed: string | null;
  vpReviewed: string | null;
  /** The value flow map: where revenue is earned, and what reaching its destination means for holders. */
  sources: (FlowNode & { id: string })[];
  paths: ValuePath[];
}

/** Messages the content script and popup send to the service worker. */
export type Request =
  | { type: 'match'; cgId: string }
  | { type: 'fundamentals'; match: Match }
  | { type: 'nav'; slug: string; range: NavRange }
  | { type: 'price'; cgId: string; days: string }
  | { type: 'growth'; slug: string }
  | { type: 'financials'; match: Match }
  | { type: 'governance'; slug: string }
  | { type: 'treasury'; slug: string }
  | { type: 'holders'; match: Match }
  | { type: 'rights'; slug: string }
  | { type: 'icon'; url: string }
  | { type: 'coinIcon'; cgId: string };

export type Response<T> = { ok: true; data: T } | { ok: false; error: string };
