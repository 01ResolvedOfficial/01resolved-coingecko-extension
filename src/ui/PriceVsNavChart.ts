import type { NavRange, Point } from '../adapters/types';
import { chartBlock, chartTypeOption, chartTypeRow } from '../content/anchors';
import type { Context, Mounted } from '../content/index';
import { hide, shadowHost, show } from '../content/mount';
import { lineChart } from './chart';
import { h, segmented, snapshotButton } from './dom';
import { brandLink } from './SidebarFundamentals';
import { snapshot } from './snapshot';

type Range = '24H' | '7D' | '1M' | '3M';

// 01Resolved serves ALL only to signed-in users and the public CoinGecko API only 365 days, hence no YTD, 1Y or Max.
const RANGES: Record<Range, { nav: NavRange; days: string }> = {
  '24H': { nav: '1D', days: '1' },
  '7D': { nav: '1W', days: '7' },
  '1M': { nav: '1M', days: '30' },
  '3M': { nav: '3M', days: '90' },
};
const RANGE_NAMES: readonly Range[] = ['24H', '7D', '1M', '3M'];
const CHART_TYPES = ['Price', 'Market Cap', 'Price vs NAV'] as const;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const dollars = (v: number, places: number): string =>
  `${v < 0 ? '-' : ''}$${Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: places, maximumFractionDigits: places })}`;

/** Axis dollars with as many decimals as the tick gap needs (at least 2): `$0.60`, `$0.2255`, `$0`. */
export const axisUsd = (v: number, step: number): string =>
  v === 0 ? '$0' : dollars(v, step > 0 ? Math.min(6, Math.max(2, Math.ceil(-Math.log10(step)))) : 2);

/** Cuts toward zero; toPrecision first, because 0.57 * 1e4 is 5699.999... in floating point. */
const cut = (v: number, k: number): number => Math.trunc(Number((v * k).toPrecision(12))) / k;

/** Hover value as the 01Resolved chart shows it: 4 decimals cut toward zero below $1 (`$0.1719`). */
export const tipUsd = (v: number): string => (Math.abs(v) < 1 ? dollars(cut(v, 1e4), 4) : dollars(cut(v, 100), 2));

/** `14:00`, UTC. */
const clock = (t: number): string => new Date(t).toISOString().slice(11, 16);

/** `9 Nov`, UTC. */
const day = (t: number): string => {
  const d = new Date(t);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
};

/** `12 Dec 2026, 14:00 UTC`. */
const stamp = (t: number): string => `${day(t)} ${new Date(t).getUTCFullYear()}, ${clock(t)} UTC`;

interface Loaded {
  nav: Point[] | null;
  price: Point[] | null;
}

/** Price vs NAV per token: a switch beside CoinGecko's chart type select, or its own section below the chart. */
export function mountPriceVsNav({ match, dark, ask }: Context): Mounted | null {
  if (match.kind !== 'ownership') return null;
  const chart = chartBlock();
  if (!chart) return null;
  const typeRow = chartTypeRow();
  const card = shadowHost('price-vs-nav', dark);
  card.host.hidden = true; // opened by the switch, or shown once NAV history arrives
  chart.after(card.host);

  let toggle: HTMLElement | null = null;
  let switchButton: HTMLButtonElement | null = null;
  if (typeRow) {
    const sw = shadowHost('nav-switch', dark);
    toggle = sw.host;
    toggle.hidden = true; // no switch for a coin without NAV history
    const open = () => {
      hide(chart);
      card.host.hidden = false;
      // The switch was just hidden with the chart; keep keyboard focus in the card.
      card.root.querySelector<HTMLElement>('.seg button[aria-pressed="true"]')?.focus();
    };
    switchButton = h('button', { type: 'button', class: 'switch', onClick: open }, 'Price vs NAV');
    sw.root.append(switchButton);
    typeRow.append(toggle);
  }

  const chartTypes = (): HTMLElement => {
    const control = segmented(
      CHART_TYPES,
      'Price vs NAV',
      (picked) => {
        if (picked === 'Price vs NAV') return;
        show(chart);
        card.host.hidden = true;
        control.replaceWith(chartTypes()); // so the card opens on Price vs NAV next time
        chartTypeOption(picked === 'Price' ? 'price' : 'market_cap')?.click();
        switchButton?.focus();
      },
      'Chart type',
    );
    return control;
  };

  let range: Range = '1M';
  const cache = new Map<Range, Loaded>();
  const slot = h('div', { class: 'slot' });

  const load = async (r: Range): Promise<Loaded> => {
    const hit = cache.get(r);
    if (hit) return hit;
    const [nav, price] = await Promise.all([
      ask<Point[]>({ type: 'nav', slug: match.slug, range: RANGES[r].nav }),
      ask<Point[]>({ type: 'price', cgId: match.cgId, days: RANGES[r].days }),
    ]);
    const loaded = { nav: nav.ok ? nav.data : null, price: price.ok ? price.data : null };
    if (nav.ok && price.ok) cache.set(r, loaded); // a failed side is asked again next time
    return loaded;
  };

  const render = (r: Range, { nav, price }: Loaded): void => {
    if (!nav || nav.length < 2) {
      slot.replaceChildren(h('div', { class: 'empty' }, 'NAV history is unavailable for this range.'));
      return;
    }
    const start = nav[0]!.t;
    slot.replaceChildren(
      lineChart({
        series: [
          { label: 'Price', color: 'var(--price)', points: (price ?? []).filter((p) => p.t >= start) },
          { label: 'NAV per token', color: 'var(--nav)', points: nav },
        ],
        height: 320,
        yAxis: 'ticks',
        xLabels: 6,
        yFormat: axisUsd,
        tipValue: tipUsd,
        width: 800,
        xFormat: r === '24H' ? clock : day,
        tipFormat: stamp,
        ariaLabel: `${match.name} price and NAV per token, ${r}`,
      }),
    );
    if (!price) slot.append(h('div', { class: 'note' }, 'CoinGecko price is unavailable right now.'));
  };

  const pick = async (r: Range): Promise<Loaded> => {
    range = r;
    if (!cache.has(r)) slot.replaceChildren(h('div', { class: 'empty' }, 'Loading…'));
    const loaded = await load(r);
    if (range === r) render(r, loaded); // a reply for a range the user has since left is dropped
    return loaded;
  };

  const download = (): Promise<void> =>
    snapshot(section, {
      dark: card.host.dataset.theme === 'dark',
      filename: `${match.slug}-price-vs-nav-${range}.png`,
      source: `Price: CoinGecko API. NAV per token: 01Resolved. ${new Date().toISOString().slice(0, 10)}`,
    });

  const section = h(
    'section',
    { class: 'section' },
    h(
      'div',
      { class: 'section-head' },
      h('div', { class: 'title' }, `${match.name} Price vs NAV`),
      h(
        'div',
        { class: 'controls' },
        toggle && chartTypes(),
        segmented(RANGE_NAMES, range, (r) => void pick(r), 'Range'),
        snapshotButton(download),
      ),
    ),
    h(
      'div',
      { class: 'legend' },
      h('span', {}, h('i', { style: 'background:var(--price)' }), 'Price (CoinGecko)'),
      h('span', {}, h('i', { style: 'background:var(--nav)' }), 'NAV per token (01Resolved)'),
    ),
    slot,
    h(
      'div',
      { class: 'note' },
      "Price from the CoinGecko API. NAV per token is 01Resolved's published NAV per adjusted share.",
    ),
    brandLink(match.slug),
  );
  card.root.append(section);

  void pick(range).then(({ nav }) => {
    if (nav && nav.length >= 2) (toggle ?? card.host).hidden = false;
  });

  return {
    present: () => card.host.isConnected && (!toggle || toggle.isConnected),
    teardown: () => {
      show(chart);
      card.host.remove();
      toggle?.remove();
    },
  };
}
