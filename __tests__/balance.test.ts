import { balances, pairwiseDebts, settleUp, type Entry } from '@/money/balance';
import { splitEqual } from '@/money/split';

const expense = (paidBy: string, amount: number, between: string[]): Entry => ({ paidBy, amount, shares: splitEqual(amount, between) });

describe('balances', () => {
  it('credits the payer and debits the shares', () => {
    const b = balances([expense('a', 300, ['a', 'b', 'c'])], ['a', 'b', 'c']);
    expect(Object.fromEntries(b)).toEqual({ a: 200, b: -100, c: -100 });
  });

  it('a payment cancels a debt', () => {
    const b = balances([expense('a', 200, ['a', 'b']), { paidBy: 'b', amount: 100, shares: [{ memberId: 'a', amount: 100 }] }], ['a', 'b']);
    expect(Object.fromEntries(b)).toEqual({ a: 0, b: 0 });
  });

  it('lists members without expenses at zero', () => {
    expect(Object.fromEntries(balances([], ['a', 'b']))).toEqual({ a: 0, b: 0 });
  });
});

describe('settleUp', () => {
  it('needs one transfer per debtor in a simple case', () => {
    const b = balances([expense('a', 300, ['a', 'b', 'c'])]);
    expect(settleUp(b)).toEqual([
      { from: 'b', to: 'a', amount: 100 },
      { from: 'c', to: 'a', amount: 100 },
    ]);
  });

  it('settles everybody to zero with at most n-1 transfers', () => {
    let seed = 42;
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
    const people = ['a', 'b', 'c', 'd', 'e', 'f'];
    for (let round = 0; round < 200; round++) {
      const entries: Entry[] = [];
      for (let i = 0; i < 1 + Math.floor(rnd() * 10); i++) {
        const between = people.filter(() => rnd() < 0.6);
        if (!between.length) continue;
        entries.push(expense(people[Math.floor(rnd() * people.length)], 1 + Math.floor(rnd() * 100000), between));
      }
      const b = balances(entries, people);
      const transfers = settleUp(b);
      expect(transfers.length).toBeLessThanOrEqual(people.length - 1);
      for (const t of transfers) {
        expect(t.amount).toBeGreaterThan(0);
        b.set(t.from, b.get(t.from)! + t.amount);
        b.set(t.to, b.get(t.to)! - t.amount);
      }
      for (const v of b.values()) expect(v).toBe(0);
    }
  });
});

describe('pairwiseDebts', () => {
  it('nets reciprocal debts while ignoring self-shares and zero amounts', () => {
    const entries: Entry[] = [
      {
        paidBy: 'a',
        amount: 150,
        shares: [
          { memberId: 'a', amount: 50 },
          { memberId: 'b', amount: 100 },
          { memberId: 'c', amount: 0 },
        ],
      },
      {
        paidBy: 'b',
        amount: 40,
        shares: [{ memberId: 'a', amount: 40 }],
      },
    ];
    expect(pairwiseDebts(entries)).toEqual([{ from: 'b', to: 'a', amount: 60 }]);
  });
});
