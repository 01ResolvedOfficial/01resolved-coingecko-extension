import type { Point } from '../adapters/types';
import { h, s } from './dom';

export interface Series {
  label: string;
  /** CSS colour, usually a custom property such as `var(--price)`. */
  color: string;
  points: Point[];
}

export interface LineChartOptions {
  series: Series[];
  height: number;
  /** Axis label. `step` is the gap between ticks, so labels can carry just enough decimals. */
  yFormat: (v: number, step: number) => string;
  /** Tooltip value; defaults to `yFormat`. */
  tipValue?: (v: number) => string;
  /** Width of the drawing in CSS pixels at its usual size, so labels render at their real size. */
  width?: number;
  xFormat: (t: number) => string;
  /** `ticks`: a labelled grid. `minmax`: only the lowest and highest value, as on the compact cards. */
  yAxis?: 'ticks' | 'minmax';
  xLabels?: number;
  /** Tooltip date format; defaults to `xFormat`. */
  tipFormat?: (t: number) => string;
  ariaLabel: string;
}

const DEFAULT_WIDTH = 800;

/** Round tick values covering [min, max]. */
export function niceTicks(min: number, max: number, count = 5): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [];
  if (min === max) return [min];
  const raw = (max - min) / Math.max(1, count - 1);
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((m) => m >= raw) ?? raw;
  const ticks: number[] = [];
  for (let v = Math.floor(min / step) * step; v <= max + step * 1e-9; v += step) ticks.push(Number(v.toPrecision(12)));
  if (ticks[ticks.length - 1]! < max) ticks.push(Number((ticks[ticks.length - 1]! + step).toPrecision(12)));
  return ticks;
}

/** Index of the point nearest to time `t` in a time-sorted list. */
export function nearest(points: Point[], t: number): number {
  let lo = 0;
  let hi = points.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (points[mid]!.t < t) lo = mid + 1;
    else hi = mid;
  }
  if (lo > 0 && Math.abs(points[lo - 1]!.t - t) <= Math.abs(points[lo]!.t - t)) return lo - 1;
  return lo;
}

/** A responsive SVG line chart with a hover readout. Series share one y axis. */
export function lineChart(o: LineChartOptions): HTMLElement {
  const all = o.series.flatMap((x) => x.points);
  const wrap = h('div', { class: 'chart' });
  if (all.length < 2) {
    wrap.append(h('div', { class: 'empty' }, 'No data for this range.'));
    return wrap;
  }
  const minmax = o.yAxis === 'minmax';
  const pad = { top: 8, right: minmax ? 64 : 60, bottom: 22, left: 4 };
  const WIDTH = o.width ?? DEFAULT_WIDTH;
  const plotW = WIDTH - pad.left - pad.right;
  const plotH = o.height - pad.top - pad.bottom;
  const t0 = Math.min(...all.map((p) => p.t));
  const t1 = Math.max(...all.map((p) => p.t));
  let lo = Math.min(...all.map((p) => p.v));
  let hi = Math.max(...all.map((p) => p.v));
  const ticks = minmax ? [lo, hi] : niceTicks(lo, hi);
  if (!minmax) {
    lo = Math.min(lo, ticks[0] ?? lo);
    hi = Math.max(hi, ticks[ticks.length - 1] ?? hi);
  }
  if (hi === lo) hi = lo + (Math.abs(lo) || 1);
  const step = ticks.length > 1 ? ticks[1]! - ticks[0]! : hi - lo;
  const x = (t: number) => pad.left + (t1 === t0 ? plotW / 2 : ((t - t0) / (t1 - t0)) * plotW);
  const y = (v: number) => pad.top + (1 - (v - lo) / (hi - lo)) * plotH;

  const svg = s('svg', { viewBox: `0 0 ${WIDTH} ${o.height}`, role: 'img', 'aria-label': o.ariaLabel });
  for (const v of ticks) {
    svg.append(
      s('line', { class: 'grid', x1: pad.left, x2: pad.left + plotW, y1: y(v), y2: y(v), 'stroke-width': 1 }),
      s('text', { class: 'axis', x: WIDTH - 2, y: y(v) + 4, 'text-anchor': 'end' }, o.yFormat(v, step)),
    );
  }
  const labels = Math.max(2, o.xLabels ?? 6);
  for (let i = 0; i < labels; i++) {
    const t = t0 + ((t1 - t0) * i) / (labels - 1);
    const anchor = i === 0 ? 'start' : i === labels - 1 ? 'end' : 'middle';
    svg.append(s('text', { class: 'axis', x: x(t), y: o.height - 4, 'text-anchor': anchor }, o.xFormat(t)));
  }
  for (const series of o.series) {
    if (series.points.length < 2) continue;
    const d = series.points.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)} ${y(p.v).toFixed(1)}`).join('');
    svg.append(
      s('path', { d, fill: 'none', style: `stroke:${series.color}`, 'stroke-width': 1.6, 'stroke-linejoin': 'round' }),
    );
  }

  const cursor = s('line', { class: 'grid', y1: pad.top, y2: pad.top + plotH, visibility: 'hidden' });
  const dots = o.series.map((series) => s('circle', { r: 3.5, style: `fill:${series.color}`, visibility: 'hidden' }));
  svg.append(cursor, ...dots);
  const tip = h('div', { class: 'tip', hidden: true });
  wrap.append(svg, tip);

  const tipFormat = o.tipFormat ?? o.xFormat;
  svg.addEventListener('mousemove', (event) => {
    const box = svg.getBoundingClientRect();
    const t = t0 + ((((event.clientX - box.left) / box.width) * WIDTH - pad.left) / plotW) * (t1 - t0);
    const rows: string[] = [];
    let shownT = t;
    o.series.forEach((series, i) => {
      const dot = dots[i]!;
      if (!series.points.length) {
        dot.setAttribute('visibility', 'hidden');
        return;
      }
      const p = series.points[nearest(series.points, t)]!;
      if (i === 0) shownT = p.t;
      dot.setAttribute('cx', String(x(p.t)));
      dot.setAttribute('cy', String(y(p.v)));
      dot.setAttribute('visibility', 'visible');
      rows.push(`${series.label}: ${(o.tipValue ?? ((n: number) => o.yFormat(n, 0)))(p.v)}`);
    });
    cursor.setAttribute('x1', String(x(shownT)));
    cursor.setAttribute('x2', String(x(shownT)));
    cursor.setAttribute('visibility', 'visible');
    tip.replaceChildren(h('div', { class: 'muted' }, tipFormat(shownT)), ...rows.map((r) => h('div', {}, r)));
    tip.hidden = false;
    const left = ((x(shownT) / WIDTH) * box.width) | 0;
    tip.style.left = `${Math.min(left + 12, box.width - tip.offsetWidth)}px`;
    tip.style.top = '0px';
  });
  svg.addEventListener('mouseleave', () => {
    tip.hidden = true;
    cursor.setAttribute('visibility', 'hidden');
    for (const dot of dots) dot.setAttribute('visibility', 'hidden');
  });
  return wrap;
}

export interface Bar {
  label: string;
  value: number;
}

/** Vertical bars with a right-hand value axis, for monthly revenue and expenses. */
export function barChart(o: {
  bars: Bar[];
  color: string;
  height: number;
  yFormat: (v: number, step: number) => string;
  ariaLabel: string;
  width?: number;
}): HTMLElement {
  const wrap = h('div', { class: 'chart' });
  const pad = { top: 8, right: 52, bottom: 22, left: 4 };
  const WIDTH = o.width ?? DEFAULT_WIDTH;
  const plotW = WIDTH - pad.left - pad.right;
  const plotH = o.height - pad.top - pad.bottom;
  const values = o.bars.map((b) => b.value);
  const ticks = niceTicks(Math.min(0, ...values), Math.max(0, ...values), 3);
  const lo = ticks[0] ?? 0;
  const hi = ticks[ticks.length - 1] === lo ? lo + 1 : (ticks[ticks.length - 1] ?? 1);
  const step = ticks.length > 1 ? ticks[1]! - ticks[0]! : 0;
  const y = (v: number) => pad.top + (1 - (v - lo) / (hi - lo)) * plotH;
  const svg = s('svg', { viewBox: `0 0 ${WIDTH} ${o.height}`, role: 'img', 'aria-label': o.ariaLabel });
  for (const v of ticks) {
    svg.append(
      s('line', { class: 'grid', x1: pad.left, x2: pad.left + plotW, y1: y(v), y2: y(v), 'stroke-width': 1 }),
      s('text', { class: 'axis', x: WIDTH - 2, y: y(v) + 4, 'text-anchor': 'end' }, o.yFormat(v, step)),
    );
  }
  const slot = plotW / Math.max(1, o.bars.length);
  const barW = Math.min(56, slot * 0.55);
  o.bars.forEach((bar, i) => {
    const cx = pad.left + slot * (i + 0.5);
    const top = Math.min(y(bar.value), y(0));
    const height = Math.max(Math.abs(y(bar.value) - y(0)), bar.value ? 1 : 0);
    svg.append(
      s(
        'rect',
        { x: cx - barW / 2, y: top, width: barW, height, rx: 2, style: `fill:${o.color}` },
        s('title', {}, `${bar.label}: ${o.yFormat(bar.value, 0)}`),
      ),
      s('text', { class: 'axis', x: cx, y: o.height - 4, 'text-anchor': 'middle' }, bar.label),
    );
  });
  wrap.append(svg);
  return wrap;
}
