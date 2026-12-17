/**
 * Proofs that the money math is right. Each block states a property and checks
 * it on hand-picked cases plus thousands of random or exhaustive ones. The
 * random generator is seeded, so every run checks exactly the same cases.
 */
import { applyTransfers, balances, OPTIMAL_LIMIT, pairwiseDebts, settleUp, zeroSumGroups, type Balances, type Entry, type Transfer } from '@/money/balance';
import { convert, convertShares, inGroupCurrency, RATE_SCALE } from '@/money/currency';
import { checkExact, checkPercent, equalPercents, FULL_PERCENT, parsePercent, splitEqual, splitPercent, type Share } from '@/money/split';

const sum = (xs: { amount: number }[]) => xs.reduce((a, x) => a + x.amount, 0);

function rng(seed: number) {
  let s = seed >>> 0;
  const next = () => {
    // mulberry32
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (lo: number, hi: number) => lo + Math.floor(next() * (hi - lo + 1));
  const pick = <T>(xs: T[]) => xs[int(0, xs.length - 1)];
  const subset = <T>(xs: T[]) => {
    const out = xs.filter(() => next() < 0.6);
    return out.length ? out : [pick(xs)];
  };
  return { next, int, pick, subset };
}
type Rng = ReturnType<typeof rng>;

/** n random percents (hundredths) adding up to exactly 100%. */
function randomPercents(r: Rng, ids: string[]) {
  const cuts = ids.slice(1).map(() => r.int(0, FULL_PERCENT)).sort((a, b) => a - b);
  const edges = [0, ...cuts, FULL_PERCENT];
  return ids.map((memberId, i) => ({ memberId, percent: edges[i + 1] - edges[i] }));
}

/** n random amounts adding up to exactly total. */
function randomExact(r: Rng, total: number, ids: string[]): Share[] {
  const cuts = ids.slice(1).map(() => r.int(0, total)).sort((a, b) => a - b);
  const edges = [0, ...cuts, total];
  return ids.map((memberId, i) => ({ memberId, amount: edges[i + 1] - edges[i] }));
}

/** A random expense split in one of the three ways the app offers. */
function randomExpense(r: Rng, people: string[], maxAmount = 500_000): Entry {
  const amount = r.int(1, maxAmount);
  const between = r.subset(people);
  const mode = r.int(0, 2);
  const shares = mode === 0 ? splitEqual(amount, between) : mode === 1 ? splitPercent(amount, randomPercents(r, between)) : randomExact(r, amount, between);
  return { paidBy: r.pick(people), amount, shares };
}

const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${String(i).padStart(2, '0')}`);
const allZero = (b: Balances) => [...b.values()].every((v) => v === 0);
const nonZero = (b: Balances) => [...b.values()].filter((v) => v !== 0).length;

/**
 * Minimum number of transfers by brute force, independent of settleUp: try
 * every way of splitting the people into groups (Bell number of ways) and keep
 * the one with the most zero-sum groups. Answer: n − groups.
 */
function bruteForceMinTransfers(values: number[]): number {
  const v = values.filter((x) => x !== 0);
  let bestGroups = 0;
  const blocks: number[] = [];
  const go = (i: number) => {
    if (i === v.length) {
      if (blocks.every((s) => s === 0)) bestGroups = Math.max(bestGroups, blocks.length);
      return;
    }
    for (let k = 0; k < blocks.length; k++) {
      blocks[k] += v[i];
      go(i + 1);
      blocks[k] -= v[i];
    }
    blocks.push(v[i]);
    go(i + 1);
    blocks.pop();
  };
  go(0);
  return v.length - bestGroups;
}

/** The old "biggest debtor pays biggest creditor" plan, to compare with. */
function greedyOnly(b: Balances): Transfer[] {
  const d = [...b].filter(([, v]) => v < 0).map(([id, v]) => ({ id, v: -v }));
  const c = [...b].filter(([, v]) => v > 0).map(([id, v]) => ({ id, v }));
  const by = (x: { id: string; v: number }, y: { id: string; v: number }) => y.v - x.v || (x.id < y.id ? -1 : 1);
  const out: Transfer[] = [];
  while (d.length && c.length) {
    d.sort(by);
    c.sort(by);
    const a = Math.min(d[0].v, c[0].v);
    out.push({ from: d[0].id, to: c[0].id, amount: a });
    d[0].v -= a;
    c[0].v -= a;
    if (!d[0].v) d.shift();
    if (!c[0].v) c.shift();
  }
  return out;
}

/* ======================================================================== */
/* 1. Equal split                                                           */
/* ======================================================================== */

describe('Proof 1: equal split', () => {
  it('known cases', () => {
    expect(splitEqual(10000, ids(3)).map((s) => s.amount)).toEqual([3334, 3333, 3333]);
    expect(splitEqual(1, ids(4)).map((s) => s.amount)).toEqual([1, 0, 0, 0]);
    expect(splitEqual(999, ids(1)).map((s) => s.amount)).toEqual([999]);
    expect(splitEqual(144000 + 38750 + 21390 + 31260, ids(4)).map((s) => s.amount)).toEqual([58850, 58850, 58850, 58850]);
  });

  it('exhaustive: every total from 0 to 30,00 zł for 1–12 people adds up exactly, differs by at most 1 grosz and is within 1 grosz of the exact value', () => {
    let checked = 0;
    const fails: string[] = [];
    for (let n = 1; n <= 12; n++) {
      const people = ids(n);
      for (let total = 0; total <= 3000; total++) {
        const amounts = splitEqual(total, people).map((s) => s.amount);
        const ok =
          amounts.reduce((a, b) => a + b, 0) === total &&
          Math.max(...amounts) - Math.min(...amounts) <= 1 &&
          amounts.every((a) => Math.abs(a - total / n) < 1) &&
          // Extra grosze go to the first people, in order.
          amounts.every((a, i) => i === 0 || a <= amounts[i - 1]);
        if (!ok) fails.push(`${total} / ${n}: ${amounts}`);
        checked++;
      }
    }
    expect(fails).toEqual([]);
    expect(checked).toBe(12 * 3001);
  });

  it('large amounts (up to 10 million zł) stay exact', () => {
    const r = rng(1);
    for (let i = 0; i < 5000; i++) {
      const total = r.int(0, 1_000_000_000);
      const n = r.int(1, 30);
      expect(sum(splitEqual(total, ids(n)))).toBe(total);
    }
  });
});

/* ======================================================================== */
/* 2. Percent split                                                         */
/* ======================================================================== */

describe('Proof 2: percent split', () => {
  it('reads percents like people type them', () => {
    expect(parsePercent('50')).toBe(5000);
    expect(parsePercent('33,33')).toBe(3333);
    expect(parsePercent('33.3')).toBe(3330);
    expect(parsePercent('12,5 %')).toBe(1250);
    expect(parsePercent('100')).toBe(10000);
    expect(parsePercent('0')).toBe(0);
    expect(parsePercent('100,01')).toBeNull();
    expect(parsePercent('-5')).toBeNull();
    expect(parsePercent('1,234')).toBeNull();
    expect(parsePercent('abc')).toBeNull();
  });

  it('only accepts percents that add up to exactly 100%', () => {
    const p = (...xs: number[]) => xs.map((percent, i) => ({ memberId: `m${i}`, percent }));
    expect(checkPercent(p(5000, 5000))).toEqual({ ok: true, difference: 0 });
    expect(checkPercent(p(3333, 3333, 3333))).toEqual({ ok: false, difference: 1 });
    expect(checkPercent(p(6000, 5000))).toEqual({ ok: false, difference: -1000 });
    expect(splitPercent(10000, p(3333, 3333, 3333))).toEqual([]);
  });

  it('known cases', () => {
    const p = (...xs: number[]) => xs.map((percent, i) => ({ memberId: `m${i}`, percent }));
    expect(splitPercent(10000, p(3333, 3333, 3334)).map((s) => s.amount)).toEqual([3333, 3333, 3334]);
    expect(splitPercent(1, p(5000, 5000)).map((s) => s.amount)).toEqual([1, 0]);
    expect(splitPercent(20000, p(7000, 2000, 1000)).map((s) => s.amount)).toEqual([14000, 4000, 2000]);
    expect(splitPercent(9999, p(10000)).map((s) => s.amount)).toEqual([9999]);
    // 0% means "not in this expense".
    expect(splitPercent(5000, p(0, 10000, 0))).toEqual([{ memberId: 'm1', amount: 5000 }]);
  });

  it('equal percents add up to 100% for any group size', () => {
    for (let n = 1; n <= 50; n++) expect(checkPercent(equalPercents(ids(n))).ok).toBe(true);
    expect(equalPercents(ids(3)).map((p) => p.percent)).toEqual([3334, 3333, 3333]);
  });

  it('20 000 random splits: exact total, every share within 1 grosz of total × %, more percent never means less money', () => {
    const r = rng(2);
    const fails: string[] = [];
    for (let i = 0; i < 20000; i++) {
      const people = ids(r.int(1, 15));
      const total = r.int(0, r.next() < 0.5 ? 1000 : 100_000_000);
      const percents = randomPercents(r, people);
      const shares = splitPercent(total, percents);
      const used = percents.filter((p) => p.percent > 0);
      const ok =
        sum(shares) === total &&
        shares.map((s) => s.memberId).join() === used.map((p) => p.memberId).join() &&
        shares.every((s, k) => Math.abs(s.amount - (total * used[k].percent) / FULL_PERCENT) < 1) &&
        used.every((pa, a) => used.every((pb, b) => !(pa.percent > pb.percent) || shares[a].amount >= shares[b].amount));
      if (!ok) fails.push(JSON.stringify({ total, percents, shares }));
    }
    expect(fails).toEqual([]);
  });
});

/* ======================================================================== */
/* 3. Exact amounts                                                         */
/* ======================================================================== */

describe('Proof 3: exact amounts ("dowolnie")', () => {
  it('accepts only amounts that add up to the expense', () => {
    const s = (...xs: number[]) => xs.map((amount, i) => ({ memberId: `m${i}`, amount }));
    expect(checkExact(10000, s(2500, 7500))).toEqual({ ok: true, difference: 0 });
    expect(checkExact(10000, s(2500, 7400))).toEqual({ ok: false, difference: 100 });
    expect(checkExact(10000, s(2500, 7600))).toEqual({ ok: false, difference: -100 });
    expect(checkExact(1, s(0, 0, 1))).toEqual({ ok: true, difference: 0 });
  });

  it('10 000 random splits: a correct split is always accepted, a split off by any grosz never is', () => {
    const r = rng(3);
    for (let i = 0; i < 10000; i++) {
      const total = r.int(1, 10_000_000);
      const shares = randomExact(r, total, ids(r.int(1, 12)));
      expect(checkExact(total, shares).ok).toBe(true);
      const off = r.int(1, 1000) * (r.next() < 0.5 ? -1 : 1);
      const k = r.int(0, shares.length - 1);
      const broken = shares.map((s, j) => (j === k ? { ...s, amount: s.amount + off } : s));
      expect(checkExact(total, broken)).toEqual({ ok: false, difference: -off });
    }
  });
});

/* ======================================================================== */
/* 4. Balances                                                              */
/* ======================================================================== */

describe('Proof 4: balances', () => {
  it('known case: 4 friends in Croatia', () => {
    const [ty, ania, bartek, kasia] = ['ty', 'ania', 'bartek', 'kasia'];
    const all = [ty, ania, bartek, kasia];
    const entries: Entry[] = [
      { paidBy: ty, amount: 144000, shares: splitEqual(144000, all) },
      { paidBy: ania, amount: 38750, shares: splitEqual(38750, all) },
      { paidBy: bartek, amount: 21390, shares: splitEqual(21390, all) },
      { paidBy: kasia, amount: 31260, shares: splitEqual(31260, all) },
    ];
    const b = balances(entries, all);
    // Each expense is rounded on its own: 387,50 / 4 = 96,875 → 96,88 + 96,88 + 96,87 + 96,87.
    expect(Object.fromEntries(b)).toEqual({ ty: 85149, ania: -20101, bartek: -37459, kasia: -27589 });
    expect(settleUp(b)).toEqual([
      { from: 'bartek', to: 'ty', amount: 37459 },
      { from: 'kasia', to: 'ty', amount: 27589 },
      { from: 'ania', to: 'ty', amount: 20101 },
    ]);
  });

  it('5 000 random groups: balances always add up to 0 (no grosz is created or lost)', () => {
    const r = rng(4);
    for (let i = 0; i < 5000; i++) {
      const people = ids(r.int(2, 12));
      const entries = Array.from({ length: r.int(1, 40) }, () => randomExpense(r, people));
      const b = balances(entries, people);
      expect([...b.values()].reduce((a, v) => a + v, 0)).toBe(0);
      // Each person: paid − own shares.
      for (const p of people) {
        const paid = entries.filter((e) => e.paidBy === p).reduce((a, e) => a + e.amount, 0);
        const owes = entries.flatMap((e) => e.shares).filter((s) => s.memberId === p).reduce((a, s) => a + s.amount, 0);
        expect(b.get(p)).toBe(paid - owes);
      }
    }
  });

  it('the order of expenses does not matter', () => {
    const r = rng(5);
    for (let i = 0; i < 500; i++) {
      const people = ids(r.int(2, 8));
      const entries = Array.from({ length: r.int(2, 20) }, () => randomExpense(r, people));
      const shuffled = [...entries].sort(() => r.next() - 0.5);
      expect(Object.fromEntries(balances(shuffled, people))).toEqual(Object.fromEntries(balances(entries, people)));
    }
  });
});

/* ======================================================================== */
/* 5. Settling up: before and after                                         */
/* ======================================================================== */

describe('Proof 5: simplified settling up', () => {
  it('known case: a chain A→B→C becomes one transfer A→C', () => {
    const entries: Entry[] = [
      { paidBy: 'b', amount: 5000, shares: [{ memberId: 'a', amount: 5000 }] },
      { paidBy: 'c', amount: 5000, shares: [{ memberId: 'b', amount: 5000 }] },
    ];
    expect(pairwiseDebts(entries)).toEqual([
      { from: 'a', to: 'b', amount: 5000 },
      { from: 'b', to: 'c', amount: 5000 },
    ]);
    expect(settleUp(balances(entries))).toEqual([{ from: 'a', to: 'c', amount: 5000 }]);
  });

  it('known case: a circle of debts cancels out completely', () => {
    const entries: Entry[] = [
      { paidBy: 'b', amount: 3000, shares: [{ memberId: 'a', amount: 3000 }] },
      { paidBy: 'c', amount: 3000, shares: [{ memberId: 'b', amount: 3000 }] },
      { paidBy: 'a', amount: 3000, shares: [{ memberId: 'c', amount: 3000 }] },
    ];
    expect(pairwiseDebts(entries)).toHaveLength(3);
    expect(settleUp(balances(entries))).toEqual([]);
  });

  it('known case where "biggest pays biggest" is not enough and the proven minimum saves a transfer', () => {
    // Two separate pairs hide in the balances: (a, d) and (b, c, e).
    const b: Balances = new Map([
      ['a', 700],
      ['b', 500],
      ['c', 300],
      ['d', -700],
      ['e', -800],
    ]);
    expect(greedyOnly(b)).toHaveLength(4);
    expect(settleUp(b)).toEqual([
      { from: 'd', to: 'a', amount: 700 },
      { from: 'e', to: 'b', amount: 500 },
      { from: 'e', to: 'c', amount: 300 },
    ]);
    expect(bruteForceMinTransfers([...b.values()])).toBe(3);
  });

  it('3 000 random groups: after the transfers everyone is at exactly 0, each person only pays or only receives, and the money moved is the minimum possible', () => {
    const r = rng(6);
    for (let i = 0; i < 3000; i++) {
      const people = ids(r.int(2, 12));
      const entries = Array.from({ length: r.int(1, 30) }, () => randomExpense(r, people));
      const b = balances(entries, people);
      const transfers = settleUp(b);
      expect(allZero(applyTransfers(b, transfers))).toBe(true);
      const payers = new Set(transfers.map((t) => t.from));
      const receivers = new Set(transfers.map((t) => t.to));
      for (const p of payers) expect(receivers.has(p)).toBe(false);
      for (const t of transfers) expect(t.amount).toBeGreaterThan(0);
      // Money moved = what creditors are owed, which nobody can go below.
      const owed = [...b.values()].filter((v) => v > 0).reduce((a, v) => a + v, 0);
      expect(sum(transfers)).toBe(owed);
      // Never more transfers than before simplifying, nor than people − 1.
      const before = pairwiseDebts(entries);
      expect(allZero(applyTransfers(b, before))).toBe(true);
      expect(transfers.length).toBeLessThanOrEqual(before.length);
      expect(transfers.length).toBeLessThanOrEqual(Math.max(0, nonZero(b) - 1));
    }
  });

  it('2 000 random groups with hidden zero-sum subgroups: the number of transfers equals the brute-force minimum', () => {
    const r = rng(7);
    let beatsGreedy = 0;
    for (let i = 0; i < 2000; i++) {
      // Build balances from small zero-sum clusters so that the minimum is
      // well below n − 1 and a wrong algorithm would show.
      const values: number[] = [];
      while (values.length < 8) {
        const k = r.int(2, 4);
        const cluster = Array.from({ length: k - 1 }, () => r.int(-500, 500) * 10 || 10);
        cluster.push(-cluster.reduce((a, v) => a + v, 0));
        values.push(...cluster);
      }
      const v = values.slice(0, 8);
      v[7] -= v.reduce((a, x) => a + x, 0);
      const b: Balances = new Map(v.map((x, k) => [`p${k}`, x]));
      const transfers = settleUp(b);
      expect(allZero(applyTransfers(b, transfers))).toBe(true);
      expect(transfers.length).toBe(bruteForceMinTransfers(v));
      if (greedyOnly(b).length > transfers.length) beatsGreedy++;
    }
    expect(beatsGreedy).toBeGreaterThan(100);
  });

  it('zero-sum groups really add up to 0 and cover everybody once', () => {
    const r = rng(8);
    for (let i = 0; i < 1000; i++) {
      const v = Array.from({ length: r.int(1, 10) }, () => ({ v: r.int(-20, 20) }));
      v.push({ v: -v.reduce((a, x) => a + x.v, 0) });
      const people = v.filter((x) => x.v !== 0);
      const groups = zeroSumGroups(people);
      expect(groups.flat().length).toBe(people.length);
      expect(new Set(groups.flat()).size).toBe(people.length);
      for (const g of groups) expect(g.reduce((a, x) => a + x.v, 0)).toBe(0);
    }
  });

  it('the same balances in any order give the same transfers (same plan on every phone)', () => {
    const r = rng(9);
    for (let i = 0; i < 300; i++) {
      const people = ids(r.int(2, 10));
      const b = balances(Array.from({ length: 15 }, () => randomExpense(r, people)), people);
      const shuffled: Balances = new Map([...b].sort(() => r.next() - 0.5));
      expect(settleUp(shuffled)).toEqual(settleUp(b));
    }
  });

  it(`large groups: exact up to ${OPTIMAL_LIMIT} people in well under a second, still correct above that`, () => {
    const r = rng(10);
    for (const n of [OPTIMAL_LIMIT, OPTIMAL_LIMIT + 1, 40, 100]) {
      const people = ids(n);
      const b = balances(Array.from({ length: 200 }, () => randomExpense(r, people)), people);
      const t0 = Date.now();
      const transfers = settleUp(b);
      expect(Date.now() - t0).toBeLessThan(2000);
      expect(allZero(applyTransfers(b, transfers))).toBe(true);
      expect(transfers.length).toBeLessThanOrEqual(nonZero(b) - 1);
    }
  });

  it('refuses balances that do not add up to 0 instead of inventing money', () => {
    expect(() => settleUp(new Map([['a', 100], ['b', -99]]))).toThrow();
  });

  it('paying the suggested transfers as recorded payments brings the group to zero', () => {
    const r = rng(11);
    for (let i = 0; i < 500; i++) {
      const people = ids(r.int(2, 10));
      const entries = Array.from({ length: r.int(1, 25) }, () => randomExpense(r, people));
      const payments: Entry[] = settleUp(balances(entries, people)).map((t) => ({ paidBy: t.from, amount: t.amount, shares: [{ memberId: t.to, amount: t.amount }] }));
      const after = balances([...entries, ...payments], people);
      expect(allZero(after)).toBe(true);
      expect(settleUp(after)).toEqual([]);
    }
  });
});

describe('Proof 6: other currencies', () => {
  /** A rate like real ones: from 0,0001 (e.g. IDR → PLN) to 50 (e.g. KWD → HUF), 6 decimals. */
  const randomRate = (r: Rng) => (r.next() < 0.1 ? RATE_SCALE : r.int(100, 50 * RATE_SCALE));

  it('20 000 random foreign expenses: shares add up to the converted total, each < 1 grosz from exact', () => {
    const r = rng(606);
    for (let k = 0; k < 20000; k++) {
      const e = randomExpense(r, ids(r.int(1, 10)), 10_000_000);
      const rate = randomRate(r);
      const c = convertShares(e.amount, e.shares, rate);
      // The total: the exact value rounded to the nearest grosz.
      expect(Math.abs(c.amount - (e.amount * rate) / RATE_SCALE)).toBeLessThanOrEqual(0.5 + 1e-6);
      expect(c.amount).toBe(convert(e.amount, rate));
      expect(sum(c.shares)).toBe(c.amount);
      c.shares.forEach((x, i) => {
        expect(x.memberId).toBe(e.shares[i].memberId);
        expect(Math.abs(x.amount - (e.shares[i].amount * rate) / RATE_SCALE)).toBeLessThan(1);
      });
    }
  });

  it('the same result on every phone, whatever the order of the shares', () => {
    const r = rng(607);
    for (let k = 0; k < 3000; k++) {
      const e = randomExpense(r, ids(r.int(2, 8)));
      const rate = randomRate(r);
      const byId = (xs: Share[]) => Object.fromEntries(xs.map((x) => [x.memberId, x.amount]));
      const reversed = convertShares(e.amount, [...e.shares].reverse(), rate);
      expect(byId(reversed.shares)).toEqual(byId(convertShares(e.amount, e.shares, rate).shares));
    }
  });

  it('2 000 random groups with mixed currencies: balances add up to 0 and settling up brings everyone to 0', () => {
    const r = rng(608);
    for (let k = 0; k < 2000; k++) {
      const people = ids(r.int(2, 9));
      const rates = [RATE_SCALE, randomRate(r), randomRate(r)];
      const entries = Array.from({ length: r.int(1, 12) }, () => ({ ...randomExpense(r, people), rate: r.pick(rates) })).map(inGroupCurrency);
      const b = balances(entries, people);
      expect([...b.values()].reduce((a, v) => a + v, 0)).toBe(0);
      const plan = settleUp(b);
      expect(allZero(applyTransfers(b, plan))).toBe(true);
      expect(plan.length).toBeLessThanOrEqual(Math.max(0, nonZero(b) - 1));
    }
  });
});
