import type { Growth, GrowthMetric, Point } from '../adapters/types';
import { chartBlock } from '../content/anchors';
import type { Context, Mounted } from '../content/index';
import { MARK, shadowHost } from '../content/mount';
import { lineChart } from './chart';
import { toPlain } from './decimal';
import { h, segmented, snapshotButton } from './dom';
import { formatCompactValue, formatValue } from './format';
import { change, dayBefore, headline, staleAsOf } from './growth';
import { brandLink } from './SidebarFundamentals';
import { snapshot } from './snapshot';

const RANGES = ['1W', '1M', '3M', '6M', '1Y', 'All'] as const;
type Range = (typeof RANGES)[number];
/** Days each range covers; null is every observation. */
const RANGE_DAYS: Record<Range, number | null> = { '1W': 7, '1M': 30, '3M': 90, '6M': 180, '1Y': 365, All: null };

const DAY_MS = 86_400_000;
// Fixed names rather than Intl, whose en-GB short month for September is "Sept".
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dayMonth = (t: number) => `${new Date(t).getUTCDate()} ${MONTHS[new Date(t).getUTCMonth()]}`;
const monthYear = (t: number) => `${MONTHS[new Date(t).getUTCMonth()]} ${new Date(t).getUTCFullYear()}`;
const fullDate = (t: number) => `${dayMonth(t)} ${new Date(t).getUTCFullYear()}`;
const utcMs = (date: string) => Date.parse(`${date}T00:00:00Z`);

/** One metric card: label, headline with change, and a sparkline of the range. */
function card(metric: GrowthMetric, asOf: string, range: Range): HTMLElement {
  const rangeDays = RANGE_DAYS[range];
  // The site's Overview tiles fall back to 30 days for 1Y and All.
  const tileDays = rangeDays !== null && rangeDays <= 180 ? rangeDays : 30;
  const value = headline(metric, asOf, tileDays);
  const plain = value && toPlain(value);
  const pct = change(metric, asOf, tileDays);

  const from = rangeDays === null ? null : dayBefore(asOf, rangeDays - 1);
  const points: Point[] = metric.observations
    .filter((p) => from === null || (p.date >= from && p.date <= asOf))
    .map((p) => ({ t: utcMs(p.date), v: Number(p.value) }));
  const span = (points.at(-1)?.t ?? 0) - (points[0]?.t ?? 0);
  const stale = staleAsOf(metric.latest?.date, asOf);

  return h(
    'div',
    {},
    h('div', { class: 'card-label' }, metric.label, stale && h('span', { class: 'muted' }, ` · ${stale}`)),
    h(
      'div',
      { class: 'card-value' },
      plain
        ? h('strong', { title: formatValue(plain, metric.unit) }, formatCompactValue(plain, metric.unit))
        : h('strong', {}, '—'),
      pct
        ? h('span', { class: pct.startsWith('-') ? 'down' : 'up' }, `${pct} vs prior ${tileDays}d`)
        : h('span', { class: 'muted' }, '—'),
    ),
    lineChart({
      series: [{ label: metric.label, color: 'var(--nav)', points }],
      height: 120,
      width: 380,
      yAxis: 'minmax',
      xLabels: 3,
      yFormat: (v) => formatCompactValue(String(v), metric.unit),
      xFormat: span > 366 * DAY_MS ? monthYear : dayMonth,
      tipFormat: fullDate,
      ariaLabel: `${metric.label}, daily, ${range}`,
    }),
  );
}

/** Operating Performance cards below the price chart (or below Price vs NAV when it is there). */
export function mountOperating({ match, dark, ask }: Context): Mounted | null {
  const anchor = document.querySelector(`[${MARK}="price-vs-nav"]`) ?? chartBlock();
  if (!anchor) return null;
  const { host, root } = shadowHost('operating', dark);
  host.hidden = true; // shown once figures arrive, so a failed request leaves no empty block
  anchor.after(host);

  void ask<Growth | null>({ type: 'growth', slug: match.slug }).then((res) => {
    if (!res.ok || !res.data?.metrics.length) return;
    const { asOf, metrics } = res.data;
    let range: Range = '1M';
    const cards = h('div', { class: 'cards' });
    const render = () => cards.replaceChildren(...metrics.map((metric) => card(metric, asOf, range)));
    const section = h('section', { class: 'section' });
    section.append(
      h(
        'div',
        { class: 'section-head' },
        h('div', { class: 'title' }, `${match.name} Operating Performance`),
        h(
          'div',
          { class: 'controls' },
          segmented(
            RANGES,
            range,
            (picked) => {
              range = picked;
              render();
            },
            'Range',
          ),
          snapshotButton(() =>
            snapshot(section, {
              dark: host.dataset.theme === 'dark',
              filename: `${match.slug}-operating-performance-${range}.png`,
              source: `01Resolved operating metrics, through ${asOf}`,
            }),
          ),
        ),
      ),
      cards,
      h(
        'div',
        { class: 'note' },
        `Daily figures through ${fullDate(utcMs(asOf))} (UTC). Flows add up the period; balances and user counts show the latest day.`,
      ),
      brandLink(match.slug),
    );
    render();
    root.append(section);
    host.hidden = false;
  });

  return { present: () => host.isConnected, teardown: () => host.remove() };
}
