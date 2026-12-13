import { describe, expect, it } from 'vitest';
import type { GrowthMetric, Observation } from '../src/adapters/types';
import { toPlain } from '../src/ui/decimal';
import { change, dayBefore, headline, staleAsOf } from '../src/ui/growth';

const days = (from: string, count: number, value: (i: number) => string, version = '1.0'): Observation[] =>
  Array.from({ length: count }, (_, i) => ({
    date: dayBefore(from, -i),
    value: value(i),
    methodologyVersion: version,
  }));

const metric = (semantics: GrowthMetric['semantics'], observations: Observation[]): GrowthMetric => ({
  id: 'x',
  label: 'X',
  unit: 'USD',
  semantics,
  definition: '',
  observations,
  latest: observations[observations.length - 1] ?? null,
});

describe('flow metrics', () => {
  // 60 days: the first 30 at 10, the last 30 at 5.
  const obs = days('2026-10-13', 60, (i) => (i < 30 ? '10' : '5'));
  const asOf = '2026-12-11';
  it('sums the last 30 days', () => expect(toPlain(headline(metric('flow', obs), asOf, 30)!)).toBe('150'));
  it('compares with the prior 30 days', () => expect(change(metric('flow', obs), asOf, 30)).toBe('-50.0%'));
  it('needs history covering the prior window', () =>
    expect(change(metric('flow', obs.slice(1)), asOf, 30)).toBeNull());
  it('skips missing days instead of counting zero', () => {
    const gappy = obs.filter((_, i) => i % 2 === 0);
    expect(toPlain(headline(metric('flow', gappy), asOf, 30)!)).toBe('75');
  });
});

describe('stock metrics', () => {
  const asOf = '2026-12-11';
  it('uses the latest day and the day N days before it', () => {
    const obs = days('2026-11-11', 31, (i) => (i === 0 ? '200' : i === 30 ? '100' : '150'));
    const m = metric('stock', obs);
    expect(toPlain(headline(m, asOf, 30)!)).toBe('100');
    expect(change(m, asOf, 30)).toBe('-50.0%');
  });
  it('shows no change across a methodology change', () => {
    const obs = [...days('2026-11-11', 30, () => '10'), ...days('2026-12-11', 1, () => '12', '1.1')];
    expect(change(metric('interval_unique', obs), asOf, 30)).toBeNull();
  });
  it('shows no change without the base day', () => {
    const obs = days('2026-11-20', 22, () => '10');
    expect(change(metric('stock', obs), asOf, 30)).toBeNull();
  });
  it('keeps the sign of a tiny fall', () => {
    const obs = days('2026-11-11', 31, (i) => (i === 0 ? '100000' : i === 30 ? '99999' : '1'));
    expect(change(metric('stock', obs), asOf, 30)).toBe('-0.0%');
  });
  it('shows a rise with a plus sign', () => {
    const obs = days('2026-11-11', 31, (i) => (i === 0 ? '100' : i === 30 ? '100' : '1'));
    expect(change(metric('stock', obs), asOf, 30)).toBe('+0.0%');
  });
});

describe('staleAsOf', () => {
  it('names the newest day only when a feed is behind', () => {
    expect(staleAsOf('2026-12-12', '2026-12-12')).toBeNull();
    expect(staleAsOf(undefined, '2026-12-12')).toBeNull();
    expect(staleAsOf('2026-12-09', '2026-12-12')).toBe('As of Dec 9');
    expect(staleAsOf('2026-01-31', '2026-12-12')).toBe('As of Jan 31');
  });
});
