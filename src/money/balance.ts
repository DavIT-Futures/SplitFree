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
 * The fewest simple transfers that settle everybody: the biggest debtor pays
 * the biggest creditor, repeatedly. At most n−1 transfers for n people.
 * Ties are broken by member id so the result is stable between runs.
 */
export function settleUp(b: Balances): Transfer[] {
  const debtors = [...b].filter(([, v]) => v < 0).map(([id, v]) => ({ id, v: -v }));
  const creditors = [...b].filter(([, v]) => v > 0).map(([id, v]) => ({ id, v }));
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
