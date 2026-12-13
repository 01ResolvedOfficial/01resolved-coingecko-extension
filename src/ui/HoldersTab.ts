import { SITE } from '../adapters/resolved';
import type { HolderRow, Holders, Match } from '../adapters/types';
import { h, snapshotButton } from './dom';
import { formatAmount, formatCount, formatPercent, formatSupplyShare, formatUsd } from './format';
import { brandLink } from './SidebarFundamentals';
import { snapshot } from './snapshot';
import type { TabDef } from './tabs';

/** The site's short address: `7qRU...2G24`. */
export const shortAddress = (address: string): string =>
  address.length <= 9 ? address : `${address.slice(0, 4)}...${address.slice(-4)}`;

/**
 * Top 10 Wallets: the ten largest shares of adjusted supply added up. Computed here exactly as the site computes it,
 * in floating point (largest wallet plus the next nine), so the cut to two decimals lands the same. Null unless the
 * rows are ranks 1 to 10 (or every eligible wallet when there are fewer) with valid shares.
 */
export function top10Share(rows: Pick<HolderRow, 'rank' | 'share'>[], eligibleHolders: number | null): string | null {
  const ranked = [...rows].sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0)).slice(0, 10);
  if (!ranked.length || eligibleHolders === null || !Number.isSafeInteger(eligibleHolders)) return null;
  if (eligibleHolders < ranked.length || ranked.length !== Math.min(10, eligibleHolders)) return null;
  const valid = (row: (typeof ranked)[number], index: number) =>
    row.rank === index + 1 && !!row.share?.trim() && Number.isFinite(Number(row.share)) && Number(row.share) >= 0;
  if (!ranked.every(valid)) return null;
  const largest = Number(ranked[0]?.share);
  const next = ranked.slice(1).reduce((total, row) => total + Number(row.share), 0);
  return largest + next > 100.000001 ? null : String(largest + next);
}

/** The holder count and supply tiles the site shows above its table; tiles without a figure are left out. */
export function holderTiles(data: Holders): [string, string][] {
  const tiles: [string, string][] = [];
  if (data.count !== null) tiles.push(['Holders', formatCount(data.count)]);
  const top10 = data.adjusted ? top10Share(data.rows, data.adjusted.holders) : null;
  if (top10) tiles.push(['Top 10 Wallets', formatPercent(top10)]);
  if (data.adjusted?.supply) tiles.push(['Adjusted Supply', formatAmount(data.adjusted.supply)]);
  return tiles;
}

/** `Showing 1-10 of 6,449 Holders`, the line under the site's table. */
export const showingLine = (shown: number, listed: number): string =>
  `Showing ${listed ? 1 : 0}-${shown} of ${formatCount(listed)} ${listed === 1 ? 'Holder' : 'Holders'}`;

function holderCell(row: HolderRow): HTMLElement {
  return h(
    'td',
    { title: row.owner },
    row.name ?? shortAddress(row.owner),
    row.pool ? h('span', { class: 'muted pool' }, 'Pool custody') : null,
  );
}

function panel(match: Match, data: Holders, isDark: () => boolean): HTMLElement {
  const section = h('section', { class: 'section', 'aria-label': `${match.name} holders from 01Resolved` });
  const symbol = match.symbol || match.name;
  const head = ['Rank', 'Holder', data.basis === 'effective' ? 'Adjusted Supply %' : 'Total Supply %', 'Amount'];
  if (data.showValue) head.push('Value');
  const table = h(
    'table',
    { class: 'holders' },
    h('thead', {}, h('tr', {}, ...head.map((label) => h('th', {}, label)))),
    h(
      'tbody',
      {},
      ...data.rows.map((row) =>
        h(
          'tr',
          {},
          h('td', { class: 'muted' }, `#${row.rank ?? '—'}`),
          holderCell(row),
          h('td', {}, formatSupplyShare(row.share)),
          h('td', {}, formatAmount(row.amount)),
          data.showValue ? h('td', {}, row.valueUsd ? formatUsd(row.valueUsd) : '-') : null,
        ),
      ),
    ),
  );
  const holdersUrl = `${SITE}/${encodeURIComponent(match.slug)}/holders`;
  section.append(
    h(
      'div',
      { class: 'section-head' },
      h('div', { class: 'title' }, `${symbol} Holders`),
      h(
        'div',
        { class: 'controls' },
        snapshotButton(() =>
          snapshot(section, {
            dark: isDark(),
            filename: `${match.slug}-holders.png`,
            source: `01Resolved holders, ${new Date().toISOString().slice(0, 10)}`,
          }),
        ),
      ),
    ),
    h(
      'div',
      { class: 'tiles' },
      ...holderTiles(data).map(([label, value]) =>
        h('div', { class: 'tile' }, h('div', { class: 'card-label' }, label), h('strong', {}, value)),
      ),
    ),
    h('div', { class: 'statement-wrap' }, table),
    h(
      'div',
      { class: 'note holders-foot' },
      showingLine(data.rows.length, data.listed),
      h('a', { href: holdersUrl, target: '_blank', rel: 'noopener' }, 'All holders on 01Resolved'),
    ),
    brandLink(match.slug),
  );
  return section;
}

/** The Holders tab: holder count, concentration and the ten largest holders, offered when 01Resolved ranks holders. */
export const holdersTab: TabDef = {
  id: 'holders',
  label: 'Holders',
  available: async ({ match, ask }) => {
    const res = await ask<Holders | null>({ type: 'holders', match });
    return res.ok && res.data != null; // also no tab when the answer carries no data at all
  },
  render: async ({ match, ask }, isDark) => {
    const res = await ask<Holders | null>({ type: 'holders', match });
    return res.ok && res.data ? panel(match, res.data, isDark) : null;
  },
};
