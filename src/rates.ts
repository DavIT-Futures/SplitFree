import { getMeta, setMeta } from '@/db/database';
import { rateFromNumber } from '@/money/currency';

/**
 * Exchange rates for expenses in another currency.
 *
 * Source: Frankfurter (https://frankfurter.dev), free and without a key; it
 * publishes the reference rates of central banks (ECB and others) once per
 * working day. For a past date it gives that day's rate (or the last working
 * day before it). Every rate found is kept on the phone, so without internet
 * the last known rate is offered, and the user can always type their own
 * (e.g. the one from the bank statement).
 */

const API = 'https://api.frankfurter.dev/v2/rate';
const TIMEOUT_MS = 8000;

export type FoundRate = {
  /** Group-currency units for 1 unit of `from`, times RATE_SCALE. */
  rate: number;
  /** Day the rate is from (can be earlier than asked: weekends, holidays). */
  date: string;
  /** 'online': just downloaded; 'saved': from the phone, no internet. */
  source: 'online' | 'saved';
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

/**
 * The rate from `from` to `to` on `date` (YYYY-MM-DD; today or a past day).
 * Falls back to the last rate saved on the phone; null when there is none.
 */
export async function findRate(from: string, to: string, date: string, fetchFn: Fetch = fetch as unknown as Fetch): Promise<FoundRate | null> {
  if (from === to) return { rate: 1_000_000, date, source: 'online' };
  const today = new Date().toISOString().slice(0, 10);
  const query = date < today ? `?date=${date}` : '';
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    const res = await fetchFn(`${API}/${from}/${to}${query}`, { signal: controller.signal }).finally(() => clearTimeout(timer));
    if (res.ok) {
      const found = parseFrankfurter(await res.json(), from, to);
      if (found) {
        await setMeta(cacheKey(from, to), JSON.stringify(found)).catch(() => undefined);
        return { ...found, source: 'online' };
      }
    }
  } catch {
    // offline or the service is down: use the saved rate
  }
  const saved = await getMeta(cacheKey(from, to)).catch(() => null);
  if (!saved) return null;
  try {
    const s = JSON.parse(saved) as { rate: number; date: string };
    return Number.isSafeInteger(s.rate) && s.rate > 0 ? { rate: s.rate, date: s.date, source: 'saved' } : null;
  } catch {
    return null;
  }
}
