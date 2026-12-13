// The proposals a project's 01Resolved Proposals tab lists, read with the same routes and parameters the tab uses.
import { getJson } from './resolved';

/** One decision-market proposal, with the fields the Proposals table shows. */
export interface Proposal {
  title: string;
  publicKey: string;
  creationDate: string | null;
  endDate: string | null;
  /** `initiated` (trading not open yet), `live` or `resolved`. */
  status: string;
  /** `approved` or `rejected` once resolved. */
  result: string | null;
  /** Decimal string. */
  totalTradeVolume: string | null;
  totalTrade: number | null;
  totalUniqueTraders: number | null;
}

/** The counts above the Proposals table. A count the API leaves out is zero. */
export interface ProposalCounts {
  total?: number;
  active?: number;
  pending?: number;
  succeeded?: number;
  executed?: number;
  defeated?: number;
}

export interface Governance {
  counts: ProposalCounts;
  /** The tab's first page: the latest proposals, newest first. */
  proposals: Proposal[];
  /** How many proposals the tab lists in all. */
  totalItems: number;
}

/** Proposals shown, as many as the tab's first page. */
export const PAGE_SIZE = 10;

/** Coins whose Proposals tab lists token votes instead, which 01Resolved shows only on its own pages. */
const TOKEN_VOTE_SLUGS = new Set(['metaplex', 'raydium', 'jupiter']);

/** The latest proposals and the counts. Null when the coin has no decision-market proposals. */
export async function governance(slug: string): Promise<Governance | null> {
  if (TOKEN_VOTE_SLUGS.has(slug)) return null;
  const [list, analytics] = await Promise.all([
    getJson<{ meta?: { totalItems?: number }; data?: Proposal[] }>('/api/proposal', {
      slug,
      page: '1',
      limit: String(PAGE_SIZE),
    }),
    getJson<{ data?: ProposalCounts }>('/api/proposal/analytics', { slug }),
  ]);
  const proposals = list.data ?? [];
  if (!proposals.length) return null;
  return { counts: analytics.data ?? {}, proposals, totalItems: list.meta?.totalItems ?? proposals.length };
}
