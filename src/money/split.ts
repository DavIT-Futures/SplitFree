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
