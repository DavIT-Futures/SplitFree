import { today } from '@/dates';
import { getMeta, setMeta } from '@/db/database';
import { rateFromNumber } from '@/money/currency';

/**
 * Exchange rates for expenses in another currency. Both sources are free and
 * need no key.
 *
 * - Today: the current market rate from Coinbase's public exchange-rates API
 *   (https://docs.cdp.coinbase.com/coinbase-app/track-apis/exchange-rates),
 *   which moves during the day and covers fiat and crypto currencies.
 * - A past day, or when Coinbase does not answer: Frankfurter
 *   (https://frankfurter.dev), the reference rates of central banks (ECB and
 *   others) for that day, or the last working day before it.
 *
 * Every rate found is kept on the phone, so without internet the last known
 * rate is offered, and the user can always type their own (e.g. the one from
 * the bank statement).
 */

const LIVE_API = 'https://api.coinbase.com/v2/exchange-rates';
const DAILY_API = 'https://api.frankfurter.dev/v2/rate';
const TIMEOUT_MS = 8000;

export type FoundRate = {
  /** Group-currency units for 1 unit of `from`, times RATE_SCALE. */
  rate: number;
  /** Day the rate is from (can be earlier than asked: weekends, holidays). */
  date: string;
  /**
   * 'live': current market rate, just downloaded (time = when);
   * 'online': central-bank rate for the day, just downloaded;
   * 'saved': from the phone, no internet.
   */
  source: 'live' | 'online' | 'saved';
  /** For 'live' (and a saved live rate): when it was downloaded, ISO time. */
  time?: string;
};

type Fetch = (url: string, init?: { signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

const cacheKey = (from: string, to: string) => `rate:${from}:${to}`;

/** Parses Frankfurter's answer: { date, base, quote, rate }. */
export function parseFrankfurter(body: unknown, from: string, to: string): { rate: number; date: string } | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  if (typeof b.rate !== 'number' || typeof b.date !== 'string') return null;
  if (typeof b.base === 'string' && b.base.toUpperCase() !== from) return null;
  if (typeof b.quote === 'string' && b.quote.toUpperCase() !== to) return null;
  const rate = rateFromNumber(b.rate);
  return rate ? { rate, date: b.date.slice(0, 10) } : null;
}

/** Parses Coinbase's answer: { data: { currency: "EUR", rates: { PLN: "4.2537…" } } }. */
export function parseCoinbase(body: unknown, from: string, to: string): number | null {
  const data = (body as { data?: { currency?: unknown; rates?: Record<string, unknown> } } | null)?.data;
  if (!data || typeof data.currency !== 'string' || data.currency.toUpperCase() !== from) return null;
  const v = data.rates?.[to];
  if (typeof v !== 'string' && typeof v !== 'number') return null;
  return rateFromNumber(Number(v));
}

async function getJson(fetchFn: Fetch, url: string): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetchFn(url, { signal: controller.signal });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The rate from `from` to `to` on `date` (YYYY-MM-DD, local; today or a past
 * day). Today: the current market rate, else the central-bank one. A past day:
 * the central-bank rate of that day. Falls back to the last rate saved on the
 * phone; null when there is none.
 */
export async function findRate(from: string, to: string, date: string, fetchFn: Fetch = fetch as unknown as Fetch, now = new Date()): Promise<FoundRate | null> {
  if (from === to) return { rate: 1_000_000, date, source: 'online' };
  const isToday = date >= today(now);
  let found: FoundRate | null = null;

  if (isToday) {
    const rate = parseCoinbase(await getJson(fetchFn, `${LIVE_API}?currency=${encodeURIComponent(from)}`), from, to);
    if (rate) found = { rate, date: today(now), source: 'live', time: now.toISOString() };
  }
  if (!found) {
    const daily = parseFrankfurter(await getJson(fetchFn, `${DAILY_API}/${from}/${to}${isToday ? '' : `?date=${date}`}`), from, to);
    if (daily) found = { ...daily, source: 'online' };
  }
  if (found) {
    await setMeta(cacheKey(from, to), JSON.stringify({ rate: found.rate, date: found.date, time: found.time })).catch(() => undefined);
    return found;
  }

  const saved = await getMeta(cacheKey(from, to)).catch(() => null);
  if (!saved) return null;
  try {
    const s = JSON.parse(saved) as { rate: number; date: string; time?: string };
    return Number.isSafeInteger(s.rate) && s.rate > 0 ? { rate: s.rate, date: s.date, source: 'saved', time: s.time } : null;
  } catch {
    return null;
  }
}
