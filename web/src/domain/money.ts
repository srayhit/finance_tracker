// Money is always a whole number of the currency's smallest unit (paise, cents).

export type Currency = 'INR' | 'USD' | 'JPY';

/** Offered in the app today. JPY exists to prove the rules work without decimals. */
export const OFFERED: readonly Currency[] = ['INR', 'USD'];

const INFO: Record<Currency, { decimals: number; symbol: string; indian: boolean }> = {
  INR: { decimals: 2, symbol: '₹', indian: true },
  USD: { decimals: 2, symbol: '$', indian: false },
  JPY: { decimals: 0, symbol: '¥', indian: false },
};

/** An exchange rate or percentage is a whole number of millionths. */
export const MICRO = 1_000_000;

/** a × b ÷ c, exact, rounded to nearest with halves away from zero. */
export function mulDiv(a: number, b: number, c: number): number {
  if (![a, b, c].every(Number.isSafeInteger)) throw new RangeError('Expected whole numbers.');
  if (c === 0) throw new RangeError('Cannot divide by zero.');
  const n = BigInt(a) * BigInt(b);
  const d = BigInt(c);
  const negative = n < 0n !== d < 0n;
  const abs = (x: bigint) => (x < 0n ? -x : x);
  const q = (abs(n) * 2n + abs(d)) / (abs(d) * 2n);
  const result = Number(negative ? -q : q);
  if (!Number.isSafeInteger(result)) throw new RangeError('That number is too large.');
  return result === 0 ? 0 : result;
}

/** Turns typed text into a scaled whole number, or null when it is not a number. */
export function parseDecimal(text: string, decimals: number): number | null {
  const m = /^(-?)(\d[\d,]*)?(?:\.(\d*))?$/.exec(text.trim());
  if (!m || (!m[2] && !m[3])) return null;
  const whole = (m[2] ?? '0').replace(/,/g, '');
  const fraction = m[3] ?? '';
  const kept = fraction.slice(0, decimals).padEnd(decimals, '0');
  const roundUp = (fraction[decimals] ?? '0') >= '5' ? 1n : 0n;
  const value = Number(BigInt(whole + kept) + roundUp);
  if (!Number.isSafeInteger(value)) return null;
  return m[1] && value ? -value : value;
}

export const parseAmount = (text: string, currency: Currency): number | null =>
  parseDecimal(text.replace(/[₹$¥\s]/g, ''), INFO[currency].decimals);

export const parseRate = (text: string): number | null => {
  const rate = parseDecimal(text, 6);
  return rate !== null && rate > 0 ? rate : null;
};

export function formatMoney(minor: number, currency: Currency, options: { signed?: boolean } = {}): string {
  const { decimals, symbol, indian } = INFO[currency];
  const digits = String(Math.abs(minor)).padStart(decimals + 1, '0');
  const whole = digits.slice(0, digits.length - decimals);
  const fraction = decimals ? '.' + digits.slice(-decimals) : '';
  const grouped = indian
    ? whole.replace(/\B(?=(\d{2})*\d{3}$)/g, ',')
    : whole.replace(/\B(?=(\d{3})+$)/g, ',');
  const sign = minor < 0 ? '-' : options.signed && minor > 0 ? '+' : '';
  return `${sign}${symbol}${grouped}${fraction}`;
}

/** `rate` is the price of one unit of `from`, in `to`, in millionths. */
export function convert(minor: number, from: Currency, to: Currency, rate: number): number {
  if (from === to) return minor;
  return mulDiv(minor, rate * 10 ** INFO[to].decimals, MICRO * 10 ** INFO[from].decimals);
}

/** The rate really paid: what one unit of `received` cost, in the sent currency. */
export function effectiveRate(sent: number, from: Currency, received: number, to: Currency): number {
  return mulDiv(sent, MICRO * 10 ** INFO[to].decimals, received * 10 ** INFO[from].decimals);
}
