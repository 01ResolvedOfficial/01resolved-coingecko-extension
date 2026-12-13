// The Holders tab: the first page of the holders table as www.01resolved.com shows it to signed-out visitors, with
// the same wallet names.
import { dec, toPlain } from '../ui/decimal';
import { getJson } from './resolved';
import type { HolderRow, Holders, Match } from './types';

interface HolderView {
  status: string;
  effectiveSupply?: string | null;
  priceUsd?: string | null;
  totalHolders?: number | null;
  eligibleHolders?: number | null;
}

interface RankedHolder {
  owner: string;
  balance: string;
  eligibleBalance?: string | null;
  rank?: number | null;
  percentageOfTotalSupply?: string | null;
  percentageOfEffectiveSupply?: string | null;
  valueUsd?: string | null;
  custody?: string | null;
}

interface HoldersPage {
  meta: { totalItems: number; holderView?: HolderView | null };
  data: RankedHolder[];
}

interface Identity {
  address: string;
  displayName: string | null;
}

interface AccountGroup {
  group: { key: string };
  accounts: { address?: string | null; name?: string | null; chain?: string | null }[];
}

/**
 * Wallet names the site sets by hand; they win over every other name. shortcut: copied from the 01Resolved website,
 * update when it adds one or serves them.
 */
const CURATED_NAMES: Record<string, string> = {
  '7SwCJg3Ti1F8fsYDvppWo3EfcgCtSerFCRfbLiV3BEuv': 'Colosseum',
  '3i1gYrx3wr5FhTQE5ZjQzDdwBbd7yNvdMxQrGVm1ZJHE': 'DBA',
  '6KMbeyFcBieui5bmf77y6XNwBY3T4eKvZvbbcJCEQffB': 'Novora',
  GaDZnWYk7BDpGcRiEUTevfrzi7RrMwCE1JH7wjLezhqn: 'Theia Research',
  Fn1ZMNAD1TGgqNMyTAXHnzVDz5nA6vneFhcwf2q5U6Ej: '1609SAT Investment Multisig (MetaDAO)',
  '6awyHMshBGVjJ3ozdSJdyyDE1CTAXUwrpNMaRGMsb4sf': 'MetaDAO DAO Multisig',
};

const holdersPage = (mint: string, supplyBasis: 'effective' | 'total') =>
  getJson<HoldersPage>('/api/project-overview/token-holders', {
    baseMint: mint,
    page: '1',
    limit: '10',
    supplyBasis,
  });

/** The project's own active accounts on Solana, by address; several names for one address are joined as the site does. */
export function registryNames(groups: AccountGroup[]): Map<string, string> {
  const names = new Map<string, Set<string>>();
  for (const group of groups) {
    if (group.group.key !== 'active') continue;
    for (const account of group.accounts) {
      const name = account.name?.trim();
      if (!account.address || !name || account.chain?.trim().toLowerCase() !== 'solana') continue;
      names.set(account.address, (names.get(account.address) ?? new Set()).add(name));
    }
  }
  return new Map([...names].map(([address, set]) => [address, [...set].sort().join(' / ')]));
}

/** The site's order: a curated name, then the shared wallet identity, then the project's registry. */
export const walletName = (owner: string, identities: Map<string, string | null>, registry: Map<string, string>) =>
  CURATED_NAMES[owner] || registry.get(owner) || identities.get(owner) || null;

/** Balance times the snapshot price, exact, as the site values a total-supply row the API leaves unvalued. */
export function holderValue(balance: string, price: string | null | undefined): string | null {
  if (!price?.trim()) return null;
  try {
    const amount = dec(balance);
    const quote = dec(price);
    if (amount.n < 0n || quote.n <= 0n) return null;
    return toPlain({ n: amount.n * quote.n, scale: amount.scale + quote.scale });
  } catch {
    return null;
  }
}

/**
 * The holders table's first page in the site's default view: adjusted supply when the coin has an adjusted view,
 * total supply otherwise. Null when 01Resolved ranks no holders for the coin.
 */
export async function holders(match: Match): Promise<Holders | null> {
  // Coins without a treasury their holders own have no adjusted view, so only total supply is asked for.
  const adjusted = match.kind === 'ownership' ? await holdersPage(match.mint, 'effective').catch(() => null) : null;
  const view = adjusted?.meta.holderView;
  const effective = view?.status === 'available';
  const body = effective && adjusted ? adjusted : await holdersPage(match.mint, 'total');
  const ranked = [...(body.data ?? [])].sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0)).slice(0, 10);
  if (!ranked.length) return null;

  const [identities, registry] = await Promise.all([
    // As on the site: shared wallet names label rows only for tracked assets.
    match.kind === 'tracked'
      ? getJson<{ data: Identity[] }>('/api/account/meta/wallet-identities', {
          chain: 'solana',
          addresses: ranked.map((row) => row.owner).join(','),
        })
          .then((res) => new Map(res.data.map((identity) => [identity.address, identity.displayName])))
          .catch(() => new Map<string, string | null>())
      : new Map<string, string | null>(),
    // Names are a nicety: the table still shows addresses when either lookup fails.
    getJson<{ data: AccountGroup[] }>('/api/account/grouped', { slug: match.slug })
      .then((res) => registryNames(res.data ?? []))
      .catch(() => new Map<string, string>()),
  ]);
  const price = body.meta.holderView?.priceUsd;
  const rows: HolderRow[] = ranked.map((row) => ({
    rank: row.rank ?? null,
    owner: row.owner,
    name: walletName(row.owner, identities, registry),
    amount: (effective ? row.eligibleBalance : row.balance) || '0',
    share: (effective ? row.percentageOfEffectiveSupply : row.percentageOfTotalSupply) ?? null,
    valueUsd: row.valueUsd ?? (effective ? null : holderValue(row.balance, price)),
    pool: row.custody === 'pool',
  }));
  return {
    basis: effective ? 'effective' : 'total',
    count: view?.totalHolders ?? body.meta.totalItems ?? null,
    listed: body.meta.totalItems ?? ranked.length,
    adjusted: effective ? { supply: view?.effectiveSupply ?? null, holders: view?.eligibleHolders ?? null } : null,
    showValue: effective || Boolean(price),
    rows,
  };
}
