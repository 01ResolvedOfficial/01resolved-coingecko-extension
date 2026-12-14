import { projectUrl } from '../adapters/resolved';
import type { Fundamentals } from '../adapters/types';
import { statsBlock } from '../content/anchors';
import type { Context, Mounted } from '../content/index';
import { shadowHost } from '../content/mount';
import { h } from './dom';
import { formatCount, formatPremium, formatRunway, formatTokenPrice, formatUsd } from './format';
import { wordmark } from './icons';

/** The "Data by 01RESOLVED" link every section carries, opening the coin's 01Resolved page. */
export function brandLink(slug: string): HTMLAnchorElement {
  return h(
    'a',
    { class: 'brand', href: projectUrl(slug), target: '_blank', rel: 'noopener', title: 'Open on 01Resolved' },
    'Data by ',
    wordmark(11),
  );
}

/** Label and value rows; rows without a figure are left out. Returns null when no row has a figure. */
export function fundamentalsRows(f: Fundamentals): [string, string, string?][] {
  const rows: [string, string, string?][] = [];
  // As in the Treasury card on the 01Resolved Financials tab, which shows these four figures together.
  if (f.navUsd) rows.push(['Treasury NAV', formatUsd(f.navUsd, 'half-up', true)]);
  if (f.navPerToken) rows.push(['NAV per Token', formatTokenPrice(f.navPerToken)]);
  if (f.premiumPct) {
    const tone = f.premiumPct.startsWith('-') ? 'down' : Number(f.premiumPct) > 0 ? 'up' : '';
    rows.push(['Premium to NAV', formatPremium(f.premiumPct), tone]);
  }
  if (f.runwayMonths?.min && f.runwayMonths.max)
    rows.push(['Runway', formatRunway(f.runwayMonths.min, f.runwayMonths.max)]);
  if (f.holders !== null) rows.push(['Holders', formatCount(f.holders)]);
  return rows;
}

/** Fundamentals block in the left column, below CoinGecko's Market Cap and Supply rows. */
export function mountSidebar({ match, dark, ask }: Context): Mounted | null {
  const anchor = statsBlock();
  if (!anchor) return null;
  const { host, root } = shadowHost('sidebar', dark);
  host.hidden = true; // shown once figures arrive, so a failed request leaves no empty block
  anchor.after(host);

  void ask<Fundamentals>({ type: 'fundamentals', match }).then((res) => {
    if (!res.ok) return;
    const rows = fundamentalsRows(res.data);
    if (!rows.length) return;
    root.append(
      h(
        'section',
        { class: 'sidebar', 'aria-label': `${match.name} fundamentals from 01Resolved` },
        h('div', { class: 'sidebar-head' }, h('div', { class: 'title' }, 'Fundamentals'), brandLink(match.slug)),
        h(
          'dl',
          { class: 'rows' },
          ...rows.map(([label, value, tone]) =>
            h('div', { class: 'row' }, h('dt', {}, label), h('dd', { class: tone || false }, value)),
          ),
        ),
      ),
    );
    host.hidden = false;
  });

  return { present: () => host.isConnected, teardown: () => host.remove() };
}
