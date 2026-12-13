import { describe, expect, it } from 'vitest';
import { axisUsd, tipUsd, yearStart } from '../src/ui/PriceVsNavChart';

describe('Price vs NAV labels', () => {
  it('cuts hover values toward zero without floating point slips', () => {
    expect(tipUsd(0.1719039315)).toBe('$0.1719');
    expect(tipUsd(0.57)).toBe('$0.5700');
    expect(tipUsd(1.15)).toBe('$1.15');
    expect(tipUsd(4.35)).toBe('$4.35');
  });

  it('gives axis labels the decimals the tick gap needs', () => {
    expect(axisUsd(0, 0.2)).toBe('$0');
    expect(axisUsd(0.6, 0.2)).toBe('$0.60');
    expect(axisUsd(0.2255, 0.0005)).toBe('$0.2255');
    expect(axisUsd(1200, 200)).toBe('$1,200.00');
  });

  it('starts YTD at midnight UTC on 1 January', () => {
    expect(new Date(yearStart(Date.UTC(2026, 11, 13, 9, 30))).toISOString()).toBe('2026-01-01T00:00:00.000Z');
    expect(new Date(yearStart(Date.UTC(2027, 0, 1, 0, 0))).toISOString()).toBe('2027-01-01T00:00:00.000Z');
  });
});
