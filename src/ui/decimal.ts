// Exact decimal arithmetic on the API's decimal strings, so sums and rounding match the 01Resolved site (which uses
// decimal.js with ROUND_HALF_UP: halves round away from zero). A value is n / 10^scale.

export interface Dec {
  n: bigint;
  scale: number;
}

export function dec(value: string | number): Dec {
  const text = typeof value === 'number' ? String(value) : value.trim();
  const match = /^([+-]?)(\d*)(?:\.(\d*))?(?:e([+-]?\d+))?$/i.exec(text);
  if (!match || (!match[2] && !match[3])) throw new Error(`Not a decimal: ${text}`);
  const [, sign, whole = '', fraction = '', exponent = '0'] = match;
  let digits = `${whole}${fraction}`.replace(/^0+(?=\d)/, '') || '0';
  let scale = fraction.length - Number(exponent);
  if (scale < 0) {
    digits += '0'.repeat(-scale);
    scale = 0;
  }
  const n = BigInt(digits);
  return { n: sign === '-' ? -n : n, scale };
}

const pow10 = (k: number) => 10n ** BigInt(k);
const rescale = (a: Dec, scale: number): bigint => a.n * pow10(scale - a.scale);

export function add(a: Dec, b: Dec): Dec {
  const scale = Math.max(a.scale, b.scale);
  return { n: rescale(a, scale) + rescale(b, scale), scale };
}

export const neg = (a: Dec): Dec => ({ n: -a.n, scale: a.scale });
export const sub = (a: Dec, b: Dec): Dec => add(a, neg(b));
export const abs = (a: Dec): Dec => ({ n: a.n < 0n ? -a.n : a.n, scale: a.scale });
export const isZero = (a: Dec): boolean => a.n === 0n;
export const isNegative = (a: Dec): boolean => a.n < 0n;
export const sum = (values: Dec[]): Dec => values.reduce(add, { n: 0n, scale: 0 });

export function compare(a: Dec, b: Dec): number {
  const d = sub(a, b).n;
  return d === 0n ? 0 : d < 0n ? -1 : 1;
}

/** Integer division rounding halves away from zero. */
function divRound(numerator: bigint, denominator: bigint): bigint {
  if (denominator < 0n) return divRound(-numerator, -denominator);
  const negative = numerator < 0n;
  const n = negative ? -numerator : numerator;
  const q = (2n * n + denominator) / (2n * denominator);
  return negative ? -q : q;
}

/** a / b, rounded half away from zero to `places` decimals. */
export function div(a: Dec, b: Dec, places: number): Dec {
  if (b.n === 0n) throw new Error('Division by zero');
  // a/b = (a.n / 10^a.s) / (b.n / 10^b.s); scaled by 10^places.
  const numerator = a.n * pow10(b.scale + places);
  const denominator = b.n * pow10(a.scale);
  return { n: divRound(numerator, denominator), scale: places };
}

export function round(a: Dec, places: number): Dec {
  if (a.scale <= places) return a;
  return { n: divRound(a.n, pow10(a.scale - places)), scale: places };
}

/** Cut to `places` decimals toward zero (the site's floor for positives and ceil for negatives). */
export function trunc(a: Dec, places: number): Dec {
  if (a.scale <= places) return a;
  return { n: a.n / pow10(a.scale - places), scale: places };
}

/** Power of ten of the leading digit: 0.1719 gives -1, 1816750 gives 6. Zero gives 0. */
export function exponent(a: Dec): number {
  const digits = (a.n < 0n ? -a.n : a.n).toString();
  return a.n === 0n ? 0 : digits.length - 1 - a.scale;
}

/** Plain digits with exactly `places` decimals (rounded half away from zero), e.g. `-1234.50`. */
export function toFixed(a: Dec, places: number): string {
  const r = round(a, places);
  const n = rescale(r, places);
  const negative = n < 0n;
  const digits = (negative ? -n : n).toString().padStart(places + 1, '0');
  const whole = places ? digits.slice(0, -places) : digits;
  const fraction = places ? `.${digits.slice(-places)}` : '';
  return `${negative && n !== 0n ? '-' : ''}${whole}${fraction}`;
}

/** Number of decimals the value actually has, ignoring trailing zeros (decimal.js `decimalPlaces`). */
export function decimalPlaces(a: Dec): number {
  if (a.scale <= 0) return 0;
  let n = a.n < 0n ? -a.n : a.n;
  let places = a.scale;
  while (places > 0 && n % 10n === 0n) {
    n /= 10n;
    places--;
  }
  return places;
}

/** Shortest string without trailing zeros (decimal.js `toString` for ordinary magnitudes). */
export function toPlain(a: Dec): string {
  return toFixed(a, decimalPlaces(a));
}

export const toNumber = (a: Dec): number => Number(toPlain(a));
