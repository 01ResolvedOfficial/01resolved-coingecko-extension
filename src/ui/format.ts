// Number formats, each matching the place on the 01Resolved site that shows the same figure.
import {
  abs,
  compare,
  type Dec,
  dec,
  decimalPlaces,
  div,
  exponent,
  isNegative,
  isZero,
  round,
  toFixed,
  toPlain,
  trunc,
} from './decimal';

/** Shown where the site shows a missing figure. */
export const UNAVAILABLE = '–';

/** Powers of ten and their suffix, largest first. */
const USD_SCALES: [number, string][] = [
  [12, 'T'],
  [9, 'B'],
  [6, 'M'],
  [3, 'K'],
];

/**
 * Compact dollars as the site's figure cards show them: `$1.81M`, `$34.58K`, `$1.80M`, `$2M`, `$590.71`, `$0`.
 * Two decimals cut toward zero (`round: 'half-up'` rounds instead), a whole number stays bare, a non-zero fraction
 * keeps two digits. Negatives (only the extension's own Net) put the minus first: `-$14.52K`.
 */
export function formatUsd(value: string | Dec, round_: 'floor' | 'half-up' = 'floor', padWhole = false): string {
  const number = typeof value === 'string' ? dec(value) : value;
  if (isZero(number)) return '$0';
  const absolute = abs(number);
  if (compare(absolute, dec('0.01')) < 0) return `${isNegative(number) ? '-' : ''}<$0.01`;
  const [power, suffix] = USD_SCALES.find(([k]) => exponent(absolute) >= k) ?? [0, ''];
  const scaled: Dec = { n: absolute.n, scale: absolute.scale + power };
  const cut = round_ === 'floor' ? trunc(scaled, 2) : round(scaled, 2);
  const [integer = '0', fraction = '00'] = toFixed(cut, 2).split('.');
  const body = `${commas(integer)}${fraction === '00' && !padWhole ? '' : `.${fraction}`}`;
  return `${isNegative(number) ? '-' : ''}$${body}${suffix}`;
}

/** Token price or NAV per token: 4 significant digits below $1 (`$0.1719`), 2 decimals from $1 up. */
export function formatTokenPrice(value: string): string {
  const parsed = dec(value);
  if (isNegative(parsed)) return UNAVAILABLE;
  if (isZero(parsed) || compare(parsed, dec('1')) >= 0) {
    const [integer = '0', fraction = '00'] = toFixed(parsed, 2).split('.');
    return `$${commas(integer)}.${fraction}`;
  }
  const rounded = round(parsed, 3 - exponent(parsed));
  return `$${toFixed(rounded, Math.max(0, 3 - exponent(rounded)))}`;
}

/** Premium (+) or discount (-) to NAV, as in the project header: `+32.45%`, `+149%`, `-12.3%`. */
export function formatPremium(value: string): string {
  const parsed = dec(value);
  const digits = toFixed(abs(parsed), 2).replace(/\.?0+$/, '');
  const sign = isZero(parsed) ? '' : isNegative(parsed) ? '-' : '+';
  return `${sign}${commas(digits.split('.')[0]!)}${digits.includes('.') ? `.${digits.split('.')[1]}` : ''}%`;
}

/**
 * A signed percentage as the ICO Return column and the buyback table's Supply Growth and Net to Holders show it: two
 * decimals cut toward zero, trailing zeros dropped (`+65.72%`, `-43%`, `-6.3%`). `zero` is how that place writes
 * nothing: `0%` in the ICO Return column, `0.00%` in the buyback table.
 */
export function formatSignedPercent(value: string, zero = '0%'): string {
  const number = trunc(dec(value), 2);
  if (isZero(number)) return zero;
  return `${isNegative(number) ? '' : '+'}${toPlain(number)}%`;
}

/** Months of runway as the Financials card shows them: `8–13 mo`, `<1 mo`, `5 mo–3 yr`, `2+ yr`. */
export function formatRunway(min: string | null | undefined, max: string | null | undefined): string {
  if (!min || !max) return UNAVAILABLE;
  let lower: Dec;
  let upper: Dec;
  try {
    lower = dec(min);
    upper = dec(max);
  } catch {
    return UNAVAILABLE;
  }
  if (isNegative(lower) || isNegative(upper)) return UNAVAILABLE;
  const [low, high] = compare(lower, upper) <= 0 ? [lower, upper] : [upper, lower];
  const floor = (a: Dec) => toFixed(trunc(a, 0), 0);
  /** Smallest whole number of `per`-sized units covering `a` (exact; `a` is not negative here). */
  const ceil = (a: Dec, per = 1n) => {
    const denominator = 10n ** BigInt(a.scale) * per;
    return String(a.n / denominator + (a.n % denominator === 0n ? 0n : 1n));
  };
  if (compare(high, dec('1')) < 0) return '<1 mo';
  if (compare(low, dec('24')) >= 0) return '2+ yr';
  if (compare(high, dec('24')) >= 0) return `${floor(low)} mo–${ceil(high, 12n)} yr`;
  return `${floor(low)}–${ceil(high)} mo`;
}

/** A count as the site's proposal tables show it: `890`, `4.77K`, `1.50K`. Two decimals cut toward zero, as in formatUsd. */
export const formatCompactCount = (value: number): string => formatUsd(String(value)).replace('$', '');

/** Whole count with thousands separators: `6,454`. */
export const formatCount = (value: number): string => commas(String(Math.round(value)));

const commas = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');

const SCALES: [Dec, string][] = [
  [dec('1000000000000'), 'T'],
  [dec('1000000000'), 'B'],
  [dec('1000000'), 'M'],
  [dec('1000'), 'K'],
];

/** Operating metric value in full: `$65,299.66`, `-$4,726.44`, `25`. The minus goes before the currency sign. */
export function formatValue(value: string, unit: 'USD' | 'count'): string {
  const number = dec(value);
  const places = unit === 'USD' ? Math.min(2, decimalPlaces(number)) : 0;
  const [integer = '0', fraction] = toFixed(abs(number), places).split('.');
  const sign = isNegative(number) && !isZero(number) ? '-' : '';
  return `${sign}${unit === 'USD' ? '$' : ''}${commas(integer)}${fraction ? `.${fraction}` : ''}`;
}

/**
 * Operating metric value, compact: `$289.6K`, `$1.2M`, `$1M`, `-$159.2K`; counts stay whole below 10,000. One
 * decimal, half away from zero, trailing zero dropped.
 */
export function formatCompactValue(value: string, unit: 'USD' | 'count'): string {
  const number = dec(value);
  const absolute = abs(number);
  for (const [scale, suffix] of SCALES) {
    if (unit === 'count' && compare(absolute, dec('10000')) < 0) break;
    if (compare(absolute, scale) >= 0) {
      const scaled = toPlain(div(absolute, scale, 1));
      return `${isNegative(number) ? '-' : ''}${unit === 'USD' ? '$' : ''}${scaled}${suffix}`;
    }
  }
  return formatValue(value, unit);
}

/** Token amount as the Asset Breakdown lists it: `995.20K`, `300K`, `1.60`, `<0.01`. Same cut as `formatUsd`. */
export const formatAmount = (value: string): string => formatUsd(value).replace('$', '');

/**
 * Share of a total in percent, as the Asset Breakdown shows it: `71.3%`, `76.82%`, `<0.01%`. The categories round
 * half up, the tokens cut to two decimals; trailing zeros are dropped.
 */
export function formatShare(percent: number, mode: 'round' | 'floor'): string {
  if (!(percent >= 0.01)) return '<0.01%';
  const value = dec(percent);
  return `${toPlain(mode === 'round' ? round(value, 2) : trunc(value, 2))}%`;
}

/** Whole months as the Runway Breakdown rows show them: `8 mo` (rounded down), `13 mo` (rounded up), `2K mo`. */
export function formatMonths(value: string | null, mode: 'floor' | 'ceil'): string {
  if (!value) return UNAVAILABLE;
  const number = dec(value);
  if (isNegative(number)) return UNAVAILABLE;
  const [power, suffix] = USD_SCALES.find(([k]) => exponent(number) >= k) ?? [0, ''];
  const scaled: Dec = { n: number.n, scale: number.scale + power };
  const whole = trunc(scaled, 0);
  const up = mode === 'ceil' && compare(whole, scaled) < 0 ? 1n : 0n;
  return `${commas(String(whole.n + up))}${suffix} mo`;
}

/**
 * Share of supply in the holders table: `6.31%`, `2%`, `<0.01%`. Two decimals rounded half up; a whole number stays
 * bare. `-` where the site has no figure.
 */
export function formatSupplyShare(value: string | null): string {
  if (value === null || value.trim() === '') return '-';
  const number = dec(value);
  if (!isZero(number) && compare(abs(number), dec('0.01')) < 0) return `${isNegative(number) ? '-' : ''}<0.01%`;
  const [integer = '0', fraction = '00'] = toFixed(number, 2).split('.');
  return `${commas(integer)}${fraction === '00' ? '' : `.${fraction}`}%`;
}

/** A percentage tile such as Top 10 Wallets: two decimals cut toward zero, trailing zeros dropped (`38.16%`, `38.1%`). */
export function formatPercent(value: string): string {
  const number = dec(value);
  if (!isZero(number) && compare(abs(number), dec('0.01')) < 0) return `${isNegative(number) ? '-' : ''}<0.01%`;
  return `${toPlain(trunc(number, 2))}%`;
}
