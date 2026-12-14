import { describe, expect, it } from 'vitest';
import { dec, div, toFixed, toPlain, trunc } from '../src/ui/decimal';
import {
  formatAmount,
  formatCompactValue,
  formatCount,
  formatPercent,
  formatPremium,
  formatRunway,
  formatSignedPercent,
  formatSupplyShare,
  formatTokenPrice,
  formatUsd,
  formatValue,
} from '../src/ui/format';

// Expected strings are what www.01resolved.com shows for the same values.
describe('formatUsd (figure cards: two decimals cut toward zero)', () => {
  it.each([
    ['1816750.02934747', '$1.81M'],
    ['1834567', '$1.83M'],
    ['1800000', '$1.80M'],
    ['2000000', '$2M'],
    ['129000', '$129K'],
    ['34587.12', '$34.58K'],
    ['51974.37996676867195024196892084', '$51.97K'],
    ['1894177.18482450733591361525081876', '$1.89M'],
    ['49305674.909115', '$49.30M'],
    ['590.71', '$590.71'],
    ['1.95', '$1.95'],
    ['0', '$0'],
    ['0.004', '<$0.01'],
    ['-14523.9', '-$14.52K'],
    ['1234567890123', '$1.23T'],
  ])('%s -> %s', (value, expected) => expect(formatUsd(value)).toBe(expected));

  it('rounds half up when asked', () => expect(formatUsd('1816750.02934747', 'half-up')).toBe('$1.82M'));
  it('pads whole amounts like the Treasury card', () => {
    expect(formatUsd('2000000', 'half-up', true)).toBe('$2.00M');
    expect(formatUsd('9535000', 'half-up', true)).toBe('$9.54M');
  });
});

describe('formatTokenPrice (NAV per token)', () => {
  it.each([
    ['0.171903931517689634', '$0.1719'],
    ['0.0012345', '$0.001235'],
    ['0.99996', '$1.000'],
    ['1.8013196435653513', '$1.80'],
    ['1234.5', '$1,234.50'],
    ['0', '$0.00'],
    ['-1', '–'],
  ])('%s -> %s', (value, expected) => expect(formatTokenPrice(value)).toBe(expected));
});

describe('formatPremium', () => {
  it.each([
    ['32.450575912998254079', '+32.45%'],
    ['149', '+149%'],
    ['-12.3', '-12.3%'],
    ['561.7349', '+561.73%'],
    ['1234.5', '+1,234.5%'],
    ['0', '0%'],
  ])('%s -> %s', (value, expected) => expect(formatPremium(value)).toBe(expected));
});

describe('formatRunway', () => {
  it.each([
    ['8.635347130427443483', '12.111666862316446149', '8–13 mo'],
    ['10', '10', '10–10 mo'],
    ['0.5', '0.9', '<1 mo'],
    ['30', '40', '2+ yr'],
    ['5.5', '36', '5 mo–3 yr'],
    ['5.5', '36.01', '5 mo–4 yr'],
    [null, '3', '–'],
    ['-1', '3', '–'],
  ])('%s, %s -> %s', (min, max, expected) => expect(formatRunway(min, max)).toBe(expected));
});

describe('operating metric values', () => {
  it.each([
    ['289590.96', 'USD', '$289.6K'],
    ['1201971.05', 'USD', '$1.2M'],
    ['-159241.74', 'USD', '-$159.2K'],
    ['1000000', 'USD', '$1M'],
    ['999950', 'USD', '$1000K'],
    ['25', 'count', '25'],
    ['9999', 'count', '9,999'],
    ['12345', 'count', '12.3K'],
    ['650.5', 'USD', '$650.5'],
  ] as const)('compact %s %s -> %s', (value, unit, expected) => expect(formatCompactValue(value, unit)).toBe(expected));

  it.each([
    ['-4726.44', 'USD', '-$4,726.44'],
    ['65299.66', 'USD', '$65,299.66'],
    ['12.5', 'count', '13'],
    ['1e-7', 'USD', '$0.00'],
  ] as const)('full %s %s -> %s', (value, unit, expected) => expect(formatValue(value, unit)).toBe(expected));

  it('formats counts', () => expect(formatCount(6454)).toBe('6,454'));
});

describe('decimal', () => {
  it('rounds halves away from zero', () => {
    expect(toFixed(dec('2.25'), 1)).toBe('2.3');
    expect(toFixed(dec('-2.25'), 1)).toBe('-2.3');
    expect(toFixed(dec('-0.04'), 1)).toBe('0.0');
  });
  it('divides exactly before rounding', () => expect(toPlain(div(dec('1'), dec('3'), 4))).toBe('0.3333'));
  it('cuts toward zero', () => expect(toPlain(trunc(dec('-1.239'), 2))).toBe('-1.23'));
  it('reads exponent notation', () => expect(toPlain(dec('1.5e3'))).toBe('1500'));
  it('rejects garbage', () => expect(() => dec('abc')).toThrow());
});

// Umbra and Ore on the 01Resolved Holders tab.
describe('holders figures', () => {
  it.each([
    ['666657.001197', '666.65K'],
    ['300000', '300K'],
    ['7000.00000510304', '7K'],
    ['145227.44907965288', '145.22K'],
    ['10568317.978644', '10.56M'],
    ['590.71', '590.71'],
    ['0.004', '<0.01'],
  ])('amount %s -> %s', (value, expected) => expect(formatAmount(value)).toBe(expected));

  it.each([
    ['6.30807100', '6.31%'],
    ['27.41973134', '27.42%'],
    ['1.32163803', '1.32%'],
    ['2.00001074', '2%'],
    ['2.105', '2.11%'],
    ['0.004', '<0.01%'],
    ['0', '0%'],
  ])('share %s -> %s', (value, expected) => expect(formatSupplyShare(value)).toBe(expected));

  it('shows a missing share as the site does', () => expect(formatSupplyShare(null)).toBe('-'));

  it.each([
    ['38.164', '38.16%'],
    ['38.169', '38.16%'],
    ['38.1', '38.1%'],
    ['40', '40%'],
    ['0.7999999999999999', '0.79%'],
  ])('percent tile %s -> %s', (value, expected) => expect(formatPercent(value)).toBe(expected));
});

describe('formatSignedPercent', () => {
  // The ICO Return column on /ownership-coins.
  it.each([
    ['65.72121214688090000000', '+65.72%'],
    ['-43.00589637586328571400', '-43%'],
    ['-25.47269295818335000000', '-25.47%'],
    ['-0.00', '0%'],
  ])('%s -> %s', (value, expected) => expect(formatSignedPercent(value)).toBe(expected));

  // Supply Growth and Net to Holders in the homepage's Buyback Tokens table.
  it.each([
    ['31.69', '+31.69%'],
    ['-22.57', '-22.57%'],
    ['-2.53', '-2.53%'],
    ['-6.30', '-6.3%'],
    ['0.00', '0.00%'],
    ['-0.00', '0.00%'],
  ])('buyback table %s -> %s', (value, expected) => expect(formatSignedPercent(value, '0.00%')).toBe(expected));
});

describe('Buybacks (Annualized)', () => {
  // The homepage's Buyback Tokens table.
  it.each([
    ['26874934.99', '$26.87M'],
    ['13326380.81', '$13.32M'],
    ['751530', '$751.53K'],
  ])('%s -> %s', (value, expected) => expect(formatUsd(value, 'floor', true)).toBe(expected));
});
