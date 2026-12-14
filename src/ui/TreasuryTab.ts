import { ICON_HOST } from '../adapters/coingecko';
import type { AllocationCategory, Allowance, Runway, Treasury } from '../adapters/treasury';
import type { Match } from '../adapters/types';
import { h, snapshotButton } from './dom';
import { formatAmount, formatMonths, formatShare, formatUsd } from './format';
import { brandLink } from './SidebarFundamentals';
import { snapshot } from './snapshot';
import type { TabDef } from './tabs';

/** The site's colours for its three categories; any other category takes one from this list in order. */
const CATEGORY_COLORS: Record<string, string> = {
  Main: '#546BF5',
  'LP Positions': '#51D09C',
  'Custodial Accounts': '#52B4D0',
};
const OTHER_COLORS = ['#F5A524', '#A78BFA', '#F472B6', '#94A3B8'];

/**
 * Percent of `whole` that `part` is. Computed here, in floating point exactly as the Asset Breakdown computes it in
 * the browser, so the rounded shares match the site's.
 */
export const share = (part: string, whole: string): number => {
  const total = Number(whole);
  return total > 0 ? (Number(part) / total) * 100 : 0;
};

/** `Dec 13, 2026 08:00 UTC`, the site's snapshot time. */
export function snapshotUtc(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const day = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  return `${day} ${date.toISOString().slice(11, 16)} UTC`;
}

/** `Dec 26, 2026` in the reader's time zone, as the site shows allowance dates. */
const localDay = (iso: string | null, timeZone?: string) =>
  iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone }) : '-';

/** The allowance window rows under Monthly allowance: dates and the amount drawn, or N/A without a window. */
export function allowanceRows(allowance: Allowance | null, timeZone?: string): [string, string][] {
  if (allowance?.status === 'not_applicable') {
    return [
      ['Period started', 'N/A'],
      ['Renews', 'N/A'],
      ['Drawn this period', 'N/A'],
    ];
  }
  if (allowance?.status !== 'ok' || allowance.amount == null) return [];
  const symbol = allowance.tokenSymbol ? ` ${allowance.tokenSymbol}` : '';
  return [
    ['Period started', localDay(allowance.periodStart, timeZone)],
    ['Renews', allowance.nextRenewalAt ? localDay(allowance.nextRenewalAt, timeZone) : 'Never (one-time)'],
    [
      'Drawn this period',
      allowance.drawnUsd != null ? formatUsd(allowance.drawnUsd) : `${formatAmount(allowance.drawn ?? '0')}${symbol}`,
    ],
  ];
}

/** The Runway Breakdown's two groups: its inputs, then the low and high ends of the runway range. */
export function runwayRows(
  runway: Runway,
  allowance: Allowance | null,
  timeZone?: string,
): { inputs: [string, string][]; range: [string, string][] } {
  return {
    inputs: [
      ['Non-native treasury', formatUsd(runway.nonNativeTreasuryValueUsd ?? '0')],
      ['Non-native LP value', formatUsd(runway.nonNativeLpValueUsd ?? '0')],
      ['Monthly allowance', formatUsd(runway.monthlySpendLimitUsd ?? '0')],
      ...allowanceRows(allowance, timeZone),
    ],
    range: [
      ['Excludes non-native LP value', formatMonths(runway.runwayExcludingLpMonths, 'floor')],
      ['Includes non-native LP value', formatMonths(runway.runwayIncludingLpMonths, 'ceil')],
    ],
  };
}

const rows = (items: [string, string][]) =>
  h(
    'dl',
    { class: 'rows' },
    ...items.map(([label, value]) => h('div', { class: 'row' }, h('dt', {}, label), h('dd', {}, value))),
  );

const FALLBACK_ICON = () => chrome.runtime.getURL('icons/token-fallback.webp');

/** A token's icon: the service worker's cached data URL when it could fetch the host, else the direct URL. */
function tokenIcon(img: HTMLImageElement): void {
  img.addEventListener('error', () => {
    if (img.src !== FALLBACK_ICON()) img.src = FALLBACK_ICON();
  });
}

function categoryCard(category: AllocationCategory, total: string, icons: Map<string, string | null>): HTMLElement {
  const accounts = `(${category.accountCount} ${category.accountCount === 1 ? 'account' : 'accounts'})`;
  return h(
    'div',
    { class: 'alloc-card' },
    h(
      'div',
      { class: 'alloc-card-head' },
      h('div', {}, h('strong', {}, category.name), h('span', { class: 'muted' }, accounts)),
      h(
        'div',
        { class: 'alloc-card-value' },
        h('strong', {}, formatUsd(category.value)),
        h('span', { class: 'muted' }, `${formatShare(share(category.value, total), 'round')} of treasury`),
      ),
    ),
    category.tokens.length
      ? h(
          'div',
          { class: 'alloc-tokens' },
          ...category.tokens.map((token) =>
            h(
              'div',
              { class: 'alloc-token' },
              h(
                'span',
                {},
                (() => {
                  const img = h('img', {
                    class: 'token-icon',
                    src: (token.url && icons.get(token.url)) || token.url || FALLBACK_ICON(),
                    alt: '',
                    referrerpolicy: 'no-referrer',
                    loading: 'lazy',
                  });
                  tokenIcon(img);
                  return img;
                })(),
                formatAmount(token.amount),
                h('span', { class: 'muted' }, ` ${token.symbol}`),
              ),
              h(
                'span',
                {},
                formatUsd(token.value),
                h('span', { class: 'muted' }, ` (${formatShare(share(token.value, category.value), 'floor')})`),
              ),
            ),
          ),
        )
      : null,
  );
}

function allocationBlock(
  { total, categories }: NonNullable<Treasury['allocation']>,
  icons: Map<string, string | null>,
): HTMLElement {
  const parts = categories.map((category, i) => ({
    category,
    color: CATEGORY_COLORS[category.name] ?? OTHER_COLORS[i % OTHER_COLORS.length],
    label: `${category.name}: ${formatShare(share(category.value, total), 'round')}`,
  }));
  return h(
    'div',
    { class: 'treasury-block' },
    h('div', { class: 'block-title' }, 'Asset Breakdown'),
    h('div', { class: 'card-label' }, 'Treasury Allocation'),
    h('div', { class: 'card-value' }, h('strong', {}, formatUsd(total))),
    h(
      'div',
      { class: 'alloc-bar', role: 'img', 'aria-label': parts.map((p) => p.label).join(', ') },
      ...parts.map((p) =>
        h('i', { style: `width:${Math.min(100, share(p.category.value, total))}%;background:${p.color}` }),
      ),
    ),
    h(
      'div',
      { class: 'alloc-legend' },
      ...parts.map((p) => h('span', {}, h('i', { style: `background:${p.color}` }), p.label)),
    ),
    h('div', { class: 'alloc-cards' }, ...parts.map((p) => categoryCard(p.category, total, icons))),
  );
}

function runwayBlock(runway: Runway, allowance: Allowance | null): HTMLElement {
  const { inputs, range } = runwayRows(runway, allowance);
  return h(
    'div',
    { class: 'treasury-block' },
    h('div', { class: 'block-title' }, 'Runway Breakdown'),
    h(
      'div',
      { class: 'runway-groups' },
      h('div', {}, h('div', { class: 'card-label' }, 'Inputs'), rows(inputs)),
      h('div', {}, h('div', { class: 'card-label' }, 'Runway Range'), rows(range)),
    ),
  );
}

function panel(match: Match, data: Treasury, isDark: () => boolean, icons: Map<string, string | null>): HTMLElement {
  const section = h('section', { class: 'section', 'aria-label': `${match.name} treasury from 01Resolved` });
  const snapshotAt = data.runway?.snapshotAt ? snapshotUtc(data.runway.snapshotAt) : '';
  section.append(
    h(
      'div',
      { class: 'section-head' },
      h('div', { class: 'title' }, `${match.name} Treasury`),
      h(
        'div',
        { class: 'controls' },
        snapshotButton(() =>
          snapshot(section, {
            dark: isDark(),
            filename: `${match.slug}-treasury.png`,
            source: `01Resolved treasury, ${new Date().toISOString().slice(0, 10)}`,
          }),
        ),
      ),
    ),
    h('div', { class: 'card-label' }, 'Treasury Value'),
    h(
      'div',
      { class: 'card-value' },
      // The Treasury card's format, as in the sidebar.
      h('strong', {}, formatUsd(data.nav, 'half-up', true)),
      snapshotAt ? h('span', { class: 'muted' }, `Snapshot ${snapshotAt}`) : null,
    ),
    data.allocation ? allocationBlock(data.allocation, icons) : '',
    data.runway ? runwayBlock(data.runway, data.allowance) : '',
    h(
      'div',
      { class: 'note' },
      "Figures as published by 01Resolved. Treasury Allocation covers the DAO's treasury accounts, while NAV applies the project's NAV methodology, so the two can differ. A category share is its part of the Treasury Allocation; a token share is its part of the category.",
    ),
    brandLink(match.slug),
  );
  return section;
}

/** The Treasury tab: NAV, the treasury by category and token, and the runway inputs. Ownership coins only. */
export const treasuryTab: TabDef = {
  id: 'treasury',
  label: 'Treasury',
  available: async ({ match, ask }) => {
    if (match.kind !== 'ownership') return false;
    const res = await ask<Treasury | null>({ type: 'treasury', slug: match.slug });
    return res.ok && Boolean(res.data && (res.data.allocation || res.data.runway));
  },
  render: async ({ match, ask }, isDark) => {
    const res = await ask<Treasury | null>({ type: 'treasury', slug: match.slug });
    if (!res.ok || !res.data || !(res.data.allocation || res.data.runway)) return null;
    // The panel draws at once with the direct icon URLs; each CoinGecko icon then swaps to the worker's cached
    // data URL, so it also renders inside Snapshot PNGs. Icons on other hosts stay direct, as on the site.
    const content = panel(match, res.data, isDark, new Map());
    for (const img of content.querySelectorAll<HTMLImageElement>('img.token-icon')) {
      const url = img.getAttribute('src') ?? '';
      if (!url.startsWith(`https://${ICON_HOST}/`)) continue;
      void ask<string | null>({ type: 'icon', url })
        .then((iconRes) => {
          if (iconRes.ok && iconRes.data) img.src = iconRes.data;
        })
        .catch(() => undefined);
    }
    return content;
  },
};
