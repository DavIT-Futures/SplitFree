import type { Share } from './split';

/**
 * Balances and settling up inside one group, in one currency.
 *
 * A payment between people ("Ania gave Bartek 50 zł") is stored the same way as
 * an expense: paid by Ania, with one share of 50 zł for Bartek. So the same
 * math covers both.
 */

export type Entry = { paidBy: string; amount: number; shares: Share[] };

/** Positive: the group owes this person. Negative: this person owes the group. */
export type Balances = Map<string, number>;

export function balances(entries: Entry[], memberIds: string[] = []): Balances {
  const b: Balances = new Map(memberIds.map((id) => [id, 0]));
  const add = (id: string, v: number) => b.set(id, (b.get(id) ?? 0) + v);
  for (const e of entries) {
    add(e.paidBy, e.amount);
    for (const s of e.shares) add(s.memberId, -s.amount);
  }
  return b;
}

export type Transfer = { from: string; to: string; amount: number };

/**
 * Up to this many people with a non-zero balance, settleUp finds the proven
 * minimum number of transfers (2^n states, ~5 M steps at 18). Above it, it
 * falls back to a greedy plan that still needs at most n−1 transfers.
 */
export const OPTIMAL_LIMIT = 18;

/**
 * The fewest transfers that bring everybody to zero.
 *
 * Why it is the minimum: draw every transfer as an edge between two people.
 * Each connected group of people only moves money among themselves, so their
 * balances add up to 0, and k connected people need at least k−1 edges. So
 * any plan needs at least n − g transfers, where g is the number of groups.
 * settleUp splits the n people into the largest possible number g of
 * zero-sum groups (dynamic programming over subsets) and settles each group of
 * k people with exactly k−1 transfers, so it reaches that bound.
 *
 * Ties are broken by member id so the result is the same on every phone.
 */
export function settleUp(b: Balances): Transfer[] {
  const people = [...b]
    .filter(([, v]) => v !== 0)
    .map(([id, v]) => ({ id, v }))
    .sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
  if (people.reduce((a, p) => a + p.v, 0) !== 0) throw new Error('Balances do not add up to zero');
  if (people.length > OPTIMAL_LIMIT) return greedy(people);
  return zeroSumGroups(people).flatMap(greedy);
}

/** Largest partition of people into groups whose balances add up to 0. */
export function zeroSumGroups<T extends { v: number }>(people: T[]): T[][] {
  const n = people.length;
  if (!n) return [];
  const full = (1 << n) - 1;
  const sum = new Float64Array(full + 1);
  const best = new Int32Array(full + 1);
  for (let mask = 1; mask <= full; mask++) {
    const low = mask & -mask;
    sum[mask] = sum[mask ^ low] + people[31 - Math.clz32(low)].v;
    let m = 0;
    for (let rest = mask; rest; rest &= rest - 1) m = Math.max(m, best[mask ^ (rest & -rest)]);
    best[mask] = m + (sum[mask] === 0 ? 1 : 0);
  }
  // Walk back from everybody to nobody; each zero-sum set passed on the way
  // closes one group.
  const groups: T[][] = [];
  let current: T[] = [];
  for (let mask = full; mask; ) {
    let pick = -1;
    for (let i = 0; i < n; i++) {
      if (!(mask & (1 << i))) continue;
      if (pick < 0 || best[mask ^ (1 << i)] > best[mask ^ (1 << pick)]) pick = i;
    }
    current.push(people[pick]);
    mask ^= 1 << pick;
    if (sum[mask] === 0) {
      groups.push(current);
      current = [];
    }
  }
  return groups;
}

/**
 * Biggest debtor pays the biggest creditor, repeatedly. Every transfer brings
 * at least one person to zero and the last one brings two, so k people need at
 * most k−1 transfers.
 */
function greedy(people: { id: string; v: number }[]): Transfer[] {
  const debtors = people.filter((p) => p.v < 0).map((p) => ({ id: p.id, v: -p.v }));
  const creditors = people.filter((p) => p.v > 0).map((p) => ({ id: p.id, v: p.v }));
  const byAmount = (x: { id: string; v: number }, y: { id: string; v: number }) => y.v - x.v || (x.id < y.id ? -1 : 1);
  const out: Transfer[] = [];
  while (debtors.length && creditors.length) {
    debtors.sort(byAmount);
    creditors.sort(byAmount);
    const d = debtors[0];
    const c = creditors[0];
    const amount = Math.min(d.v, c.v);
    out.push({ from: d.id, to: c.id, amount });
    d.v -= amount;
    c.v -= amount;
    if (d.v === 0) debtors.shift();
    if (c.v === 0) creditors.shift();
  }
  return out;
}

/** Balances after doing the transfers: should be all zeros. */
export function applyTransfers(b: Balances, transfers: Transfer[]): Balances {
  const out: Balances = new Map(b);
  for (const t of transfers) {
    out.set(t.from, (out.get(t.from) ?? 0) + t.amount);
    out.set(t.to, (out.get(t.to) ?? 0) - t.amount);
  }
  return out;
}

/**
 * The "naive" plan before simplifying: every share inside every expense is a
 * separate debt to the payer, netted only between the same two people.
 */
export function pairwiseDebts(entries: Entry[]): Transfer[] {
  const owed = new Map<string, number>();
  const key = (a: string, b: string) => `${a}\u0000${b}`;
  for (const e of entries) {
    for (const s of e.shares) {
      if (s.memberId === e.paidBy || s.amount === 0) continue;
      owed.set(key(s.memberId, e.paidBy), (owed.get(key(s.memberId, e.paidBy)) ?? 0) + s.amount);
    }
  }
  const out: Transfer[] = [];
  const done = new Set<string>();
  for (const [k, v] of [...owed].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const [from, to] = k.split('\u0000');
    if (done.has(k)) continue;
    const back = owed.get(key(to, from)) ?? 0;
    done.add(k).add(key(to, from));
    if (v > back) out.push({ from, to, amount: v - back });
    else if (back > v) out.push({ from: to, to: from, amount: back - v });
  }
  return out;
}
