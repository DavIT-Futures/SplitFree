/**
 * Money is kept as whole minor units (grosze, cents) in integers, so sums never
 * pick up floating-point errors. Every amount goes with its ISO 4217 currency.
 */

export type Currency = string;

/** Currencies offered first when creating a group; any ISO code works. */
export const COMMON_CURRENCIES: Currency[] = ['PLN', 'EUR', 'USD', 'GBP', 'CHF', 'CZK', 'NOK', 'SEK'];

/** Minor units per major unit. Every currency in the app has two decimals for now. */
const SCALE = 100;

/**
 * Parses what the user typed ("12,50", "12.5", "1 200", "1 200,00 zł") into
 * minor units. Returns null for empty, negative or malformed input.
 */
export function parseAmount(input: string): number | null {
  const s = input
    .replace(/[\s ]/g, '')
    .replace(/[^\d.,-]/g, '')
    .replace(',', '.');
  if (!/^\d+(\.\d{0,2})?$/.test(s)) return null;
  const [whole, frac = ''] = s.split('.');
  const minor = Number(whole) * SCALE + Number(frac.padEnd(2, '0'));
  return Number.isSafeInteger(minor) ? minor : null;
}

/** 123456 → "1 234,56" (Polish) or "1,234.56" (English), without the currency. */
export function formatNumber(minor: number, lang: 'pl' | 'en' = 'pl'): string {
  const sign = minor < 0 ? '-' : '';
  const abs = Math.abs(minor);
  const whole = Math.floor(abs / SCALE)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, lang === 'pl' ? ' ' : ',');
  const frac = (abs % SCALE).toString().padStart(2, '0');
  return `${sign}${whole}${lang === 'pl' ? ',' : '.'}${frac}`;
}

/** 123456, "PLN" → "1 234,56 PLN". */
export function formatAmount(minor: number, currency: Currency, lang: 'pl' | 'en' = 'pl'): string {
  return `${formatNumber(minor, lang)} ${currency}`;
}
