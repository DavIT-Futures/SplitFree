/**
 * Splitting one expense between people. Every function returns shares in
 * minor units that add up exactly to the total; the leftover grosze from
 * rounding go one each to the first people, so nobody loses more than 1 grosz.
 */

export type Share = { memberId: string; amount: number };

export type SplitMode = 'equal' | 'exact' | 'percent' | 'shares';

/** Spreads `rest` (may be negative) one unit at a time over the shares, in order. */
function spread(shares: Share[], rest: number): Share[] {
  const out = shares.map((s) => ({ ...s }));
  const step = rest > 0 ? 1 : -1;
  for (let i = 0; rest !== 0 && out.length; i = (i + 1) % out.length) {
    out[i].amount += step;
    rest -= step;
  }
  return out;
}

/** Equal parts: 100 between 3 people → 34, 33, 33. */
export function splitEqual(total: number, memberIds: string[]): Share[] {
  if (!memberIds.length) return [];
  const base = Math.trunc(total / memberIds.length);
  return spread(
    memberIds.map((memberId) => ({ memberId, amount: base })),
    total - base * memberIds.length,
  );
}

/**
 * Parts by weight: shares (2 nights vs 1 night), or percents (weights that add
 * up to 100). Uses the largest-remainder method so the result is fair and exact.
 */
export function splitWeighted(total: number, weights: { memberId: string; weight: number }[]): Share[] {
  const used = weights.filter((w) => w.weight > 0);
  const sum = used.reduce((a, w) => a + w.weight, 0);
  if (!used.length || sum <= 0) return [];
  const raw = used.map((w) => ({ memberId: w.memberId, exact: (total * w.weight) / sum }));
  const shares = raw.map((r) => ({ memberId: r.memberId, amount: Math.trunc(r.exact) }));
  let rest = total - shares.reduce((a, s) => a + s.amount, 0);
  const order = raw
    .map((r, i) => ({ i, frac: Math.abs(r.exact - Math.trunc(r.exact)) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  const step = rest > 0 ? 1 : -1;
  for (let k = 0; rest !== 0; k = (k + 1) % order.length) {
    shares[order[k].i].amount += step;
    rest -= step;
  }
  return shares;
}

/** Exact amounts typed by the user: valid only when they add up to the total. */
export function checkExact(total: number, shares: Share[]): { ok: boolean; difference: number } {
  const difference = total - shares.reduce((a, s) => a + s.amount, 0);
  return { ok: difference === 0, difference };
}

/** Percents are kept as whole hundredths of a percent: 33,33% → 3333, 100% → 10000. */
export const PERCENT_SCALE = 100;
export const FULL_PERCENT = 100 * PERCENT_SCALE;

/** "33,33" / "33.3" / "50" → hundredths of a percent; null when malformed or over 100. */
export function parsePercent(input: string): number | null {
  const s = input.replace(/[\s%]/g, '').replace(',', '.');
  if (!/^\d+(\.\d{0,2})?$/.test(s)) return null;
  const [whole, frac = ''] = s.split('.');
  const v = Number(whole) * PERCENT_SCALE + Number(frac.padEnd(2, '0'));
  return v <= FULL_PERCENT ? v : null;
}

/** Percents must add up to exactly 100%. `difference` is in hundredths of a percent. */
export function checkPercent(percents: { memberId: string; percent: number }[]): { ok: boolean; difference: number } {
  const difference = FULL_PERCENT - percents.reduce((a, p) => a + p.percent, 0);
  return { ok: difference === 0, difference };
}

/**
 * By percent (in hundredths, adding up to 10000). Every share is within 1 grosz
 * of the exact value and the shares add up to the total.
 */
export function splitPercent(total: number, percents: { memberId: string; percent: number }[]): Share[] {
  if (!checkPercent(percents).ok) return [];
  return splitWeighted(
    total,
    percents.map((p) => ({ memberId: p.memberId, weight: p.percent })),
  );
}

/** Equal percents for n people, in hundredths, adding up to exactly 100%: 3 → 33,34 / 33,33 / 33,33. */
export function equalPercents(memberIds: string[]): { memberId: string; percent: number }[] {
  return splitEqual(FULL_PERCENT, memberIds).map((s) => ({ memberId: s.memberId, percent: s.amount }));
}

/**
 * How to show a saved split when editing: "equal" when the shares are exactly
 * what splitEqual gives for those people (in the group's order), otherwise the
 * exact amounts. Percents and shares come back as exact amounts, which keeps
 * every grosz as it was.
 */
export function inferSplit(total: number, shares: Share[], memberOrder: string[]): { mode: 'equal'; between: string[] } | { mode: 'exact' } {
  const between = memberOrder.filter((id) => shares.some((s) => s.memberId === id && s.amount !== 0));
  const equal = splitEqual(total, between);
  const same = equal.length === shares.filter((s) => s.amount !== 0).length && equal.every((e) => shares.find((s) => s.memberId === e.memberId)?.amount === e.amount);
  return same ? { mode: 'equal', between } : { mode: 'exact' };
}
