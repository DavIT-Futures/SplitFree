import type { Entry } from './balance';
import type { Share } from './split';

/**
 * Expenses in other currencies than the group's.
 *
 * An expense keeps what was really paid (100,00 EUR) and its split in that
 * currency, plus the exchange rate to the group's currency. Balances and
 * settling up happen in the group's currency only, so the existing math stays
 * as it was: every foreign expense is first turned into a group-currency entry
 * that adds up exactly, grosz for grosz.
 *
 * The rate is an integer: units of the group's currency for 1 unit of the
 * expense's currency, times RATE_SCALE (6 decimals). "1 EUR = 4,2537 PLN" is
 * 4 253 700. Integers and BigInt keep the result the same on every phone.
 */

export const RATE_SCALE = 1_000_000;
/** Rate of an expense in the group's own currency. */
export const SAME = RATE_SCALE;

const S = BigInt(RATE_SCALE);

/** "4,2537" / "4.2537" / "0.000123" → 4253700 / 123; null when empty, zero, malformed or too precise. */
export function parseRate(input: string): number | null {
  const s = input.replace(/\s/g, '').replace(',', '.');
  if (!/^\d+(\.\d{0,6})?$/.test(s)) return null;
  const [whole, frac = ''] = s.split('.');
  const v = Number(whole) * RATE_SCALE + Number(frac.padEnd(6, '0'));
  return v > 0 && Number.isSafeInteger(v) ? v : null;
}

/** 4253700 → "4,2537" (pl) / "4.2537" (en); trailing zeros dropped, at least 2 decimals. */
export function formatRate(rate: number, lang: 'pl' | 'en' = 'pl'): string {
  const whole = Math.floor(rate / RATE_SCALE);
  const frac = String(rate % RATE_SCALE)
    .padStart(6, '0')
    .replace(/0+$/, '')
    .padEnd(2, '0');
  return `${whole}${lang === 'pl' ? ',' : '.'}${frac}`;
}

/** A rate from a decimal number (e.g. from an API), rounded to 6 decimals. Null for nonsense. */
export function rateFromNumber(x: number): number | null {
  if (!Number.isFinite(x) || x <= 0) return null;
  const v = Math.round(x * RATE_SCALE);
  return v > 0 && Number.isSafeInteger(v) ? v : null;
}

/** Rounds n / d (d > 0) to the nearest integer, halves away from zero. */
function divRound(n: bigint, d: bigint): bigint {
  const neg = n < 0n;
  const a = neg ? -n : n;
  const q = (2n * a + d) / (2n * d);
  return neg ? -q : q;
}

/** Converts an amount in minor units by the rate, to the nearest grosz (halves up). */
export function convert(minor: number, rate: number): number {
  if (rate === SAME) return minor;
  return Number(divRound(BigInt(minor) * BigInt(rate), S));
}

/**
 * Converts the shares of one expense. The total is convert(amount); each share
 * is its exact converted value rounded down or up (so less than 1 grosz off),
 * and the leftover grosze go to the largest remainders (ties: lowest member id),
 * so the shares add up to the converted total exactly and every phone gets the
 * same result whatever order it keeps the shares in. Shares must be non-negative and add up to the amount.
 */
export function convertShares(amount: number, shares: Share[], rate: number): { amount: number; shares: Share[] } {
  if (rate === SAME) return { amount, shares: shares.map((x) => ({ ...x })) };
  const total = convert(amount, rate);
  const r = BigInt(rate);
  const parts = shares.map((x, i) => {
    const exact = BigInt(x.amount) * r;
    return { i, memberId: x.memberId, floor: Number(exact / S), rem: exact % S };
  });
  let rest = total - parts.reduce((a, p) => a + p.floor, 0);
  const out = parts.map((p) => ({ memberId: p.memberId, amount: p.floor }));
  // Ties go by member id, not by position: phones can list the shares in a different order.
  const order = [...parts].sort((a, b) => (b.rem > a.rem ? 1 : b.rem < a.rem ? -1 : a.memberId < b.memberId ? -1 : a.memberId > b.memberId ? 1 : a.i - b.i));
  // rest is between 0 and the number of shares: see the proof in the tests.
  for (let k = 0; rest > 0 && order.length; k++, rest--) out[order[k % order.length].i].amount += 1;
  return { amount: total, shares: out };
}

/** Anything with an amount, shares and a rate: an expense or a payment. */
export type ForeignEntry = Entry & { rate?: number };

/** The same entry in the group's currency. */
export function inGroupCurrency(e: ForeignEntry): Entry {
  const c = convertShares(e.amount, e.shares, e.rate ?? SAME);
  return { paidBy: e.paidBy, amount: c.amount, shares: c.shares };
}
