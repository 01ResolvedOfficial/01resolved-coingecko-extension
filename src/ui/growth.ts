// Operating metric figures, computed the same way as the Growth Feed tiles on the 01Resolved project Overview.
import type { GrowthMetric } from '../adapters/types';
import { abs, type Dec, dec, div, isNegative, isZero, sub, sum, toFixed } from './decimal';

export const dayBefore = (date: string, days: number): string =>
  new Date(Date.parse(`${date}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);

/** Sum of the reported days in [from, to]. Missing days count as nothing, never zero; null when there are none. */
export function windowSum(metric: GrowthMetric, from: string, to: string): Dec | null {
  const points = metric.observations.filter((p) => p.date >= from && p.date <= to);
  return points.length ? sum(points.map((p) => dec(p.value))) : null;
}

/** Headline: a flow sums the last `days` UTC days ending `asOf`; a stock or a unique count is the latest day. */
export function headline(metric: GrowthMetric, asOf: string, days: number): Dec | null {
  if (metric.semantics === 'flow') return windowSum(metric, dayBefore(asOf, days - 1), asOf);
  return metric.latest ? dec(metric.latest.value) : null;
}

/** (current - base) / |base| * 100 to one decimal, half away from zero. A tiny fall keeps its sign: `-0.0`. */
const pct = (current: Dec, base: Dec): string => {
  const diff = sub(current, base);
  const rounded = toFixed(div({ n: (diff.n < 0n ? -diff.n : diff.n) * 100n, scale: diff.scale }, abs(base), 1), 1);
  return `${isNegative(diff) ? '-' : '+'}${rounded}`;
};

/**
 * Percent change shown next to the headline, or null when the site shows none: a flow compares with the prior
 * window of the same length; a stock or a unique count compares the latest day with the day `days` before it,
 * provided the methodology did not change between them.
 */
export function change(metric: GrowthMetric, asOf: string, days: number): string | null {
  if (metric.semantics === 'flow') {
    const current = windowSum(metric, dayBefore(asOf, days - 1), asOf);
    const previousFrom = dayBefore(asOf, 2 * days - 1);
    const previous = windowSum(metric, previousFrom, dayBefore(asOf, days));
    if (!current || !previous || isZero(previous)) return null;
    if (!metric.observations.some((p) => p.date <= previousFrom)) return null;
    return `${pct(current, previous)}%`;
  }
  const latest = metric.latest;
  if (!latest) return null;
  const base = metric.observations.find((p) => p.date === dayBefore(latest.date, days));
  if (!base || base.methodologyVersion !== latest.methodologyVersion) return null;
  const baseValue = dec(base.value);
  if (isZero(baseValue)) return null;
  return `${pct(dec(latest.value), baseValue)}%`;
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** `As of Dec 9` for a metric whose newest day is older than the day the figures run through, as the site notes it. */
export const staleAsOf = (latest: string | undefined, asOf: string): string | null =>
  !latest || latest >= asOf
    ? null
    : `As of ${SHORT_MONTHS[Number(latest.slice(5, 7)) - 1]} ${Number(latest.slice(8, 10))}`;
