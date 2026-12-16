import { checkExact, splitEqual, splitWeighted } from '@/money/split';

const sum = (xs: { amount: number }[]) => xs.reduce((a, x) => a + x.amount, 0);

describe('splitEqual', () => {
  it('gives leftover grosze to the first people', () => {
    expect(splitEqual(100, ['a', 'b', 'c']).map((s) => s.amount)).toEqual([34, 33, 33]);
    expect(splitEqual(200, ['a', 'b', 'c']).map((s) => s.amount)).toEqual([67, 67, 66]);
  });

  it('always adds up to the total', () => {
    for (let total = -50; total <= 1000; total += 7) {
      for (let n = 1; n <= 7; n++) {
        const ids = Array.from({ length: n }, (_, i) => `m${i}`);
        const shares = splitEqual(total, ids);
        expect(sum(shares)).toBe(total);
        const amounts = shares.map((s) => s.amount);
        expect(Math.max(...amounts) - Math.min(...amounts)).toBeLessThanOrEqual(1);
      }
    }
  });

  it('returns nothing for nobody', () => expect(splitEqual(100, [])).toEqual([]));
});

describe('splitWeighted', () => {
  it('splits by shares (nights)', () => {
    const s = splitWeighted(30000, [
      { memberId: 'a', weight: 2 },
      { memberId: 'b', weight: 1 },
    ]);
    expect(s).toEqual([
      { memberId: 'a', amount: 20000 },
      { memberId: 'b', amount: 10000 },
    ]);
  });

  it('splits by percent with largest remainder', () => {
    const s = splitWeighted(1000, [
      { memberId: 'a', weight: 33.33 },
      { memberId: 'b', weight: 33.33 },
      { memberId: 'c', weight: 33.34 },
    ]);
    expect(sum(s)).toBe(1000);
  });

  it('skips zero weights and always adds up', () => {
    for (let total = 1; total < 5000; total += 37) {
      const s = splitWeighted(total, [
        { memberId: 'a', weight: 1 },
        { memberId: 'b', weight: 0 },
        { memberId: 'c', weight: 3 },
        { memberId: 'd', weight: 7 },
      ]);
      expect(s.map((x) => x.memberId)).toEqual(['a', 'c', 'd']);
      expect(sum(s)).toBe(total);
    }
  });
});

describe('checkExact', () => {
  it('reports the difference', () => {
    expect(checkExact(100, [{ memberId: 'a', amount: 60 }, { memberId: 'b', amount: 40 }])).toEqual({ ok: true, difference: 0 });
    expect(checkExact(100, [{ memberId: 'a', amount: 60 }])).toEqual({ ok: false, difference: 40 });
  });
});

describe('inferSplit (editing a saved expense)', () => {
  const { inferSplit, splitEqual: eq, splitWeighted: w } = require('@/money/split') as typeof import('@/money/split');
  it('recognises an equal split between some people', () => {
    expect(inferSplit(100, eq(100, ['a', 'c']), ['a', 'b', 'c'])).toEqual({ mode: 'equal', between: ['a', 'c'] });
    expect(inferSplit(100, eq(100, ['a', 'b', 'c']), ['a', 'b', 'c'])).toEqual({ mode: 'equal', between: ['a', 'b', 'c'] });
  });
  it('falls back to exact amounts for anything else', () => {
    expect(inferSplit(300, w(300, [{ memberId: 'a', weight: 2 }, { memberId: 'b', weight: 1 }]), ['a', 'b'])).toEqual({ mode: 'exact' });
    // Same people but the extra grosz on someone else than splitEqual would put it.
    expect(inferSplit(100, [{ memberId: 'a', amount: 33 }, { memberId: 'b', amount: 34 }, { memberId: 'c', amount: 33 }], ['a', 'b', 'c'])).toEqual({ mode: 'exact' });
  });
});
