import { applyTransfers, balances, settleUp } from '@/money/balance';
import { convert, convertShares, formatRate, inGroupCurrency, parseRate, rateFromNumber, SAME } from '@/money/currency';
import { splitEqual } from '@/money/split';

describe('rates as integers', () => {
  it.each([
    ['4,2537', 4_253_700],
    ['4.2537', 4_253_700],
    ['1', 1_000_000],
    ['0,000001', 1],
    [' 0.23 ', 230_000],
  ])('parseRate(%p) = %p', (s, v) => expect(parseRate(s)).toBe(v));

  it.each(['', '0', '0,0000001', '-4', 'abc', '4,25,3'])('parseRate(%p) is null', (s) => expect(parseRate(s)).toBeNull());

  it('formats back the same', () => {
    expect(formatRate(4_253_700, 'pl')).toBe('4,2537');
    expect(formatRate(4_253_700, 'en')).toBe('4.2537');
    expect(formatRate(1_000_000)).toBe('1,00');
    expect(formatRate(123)).toBe('0,000123');
    for (const r of [1, 99, 230_000, 4_253_700, 123_456_789]) expect(parseRate(formatRate(r))).toBe(r);
  });

  it('rounds API numbers to 6 decimals', () => {
    expect(rateFromNumber(4.25371)).toBe(4_253_710);
    expect(rateFromNumber(0.2351234567)).toBe(235_123);
    expect(rateFromNumber(0)).toBeNull();
    expect(rateFromNumber(Number.NaN)).toBeNull();
  });
});

describe('convert', () => {
  it('rounds to the nearest grosz, halves up', () => {
    expect(convert(10000, 4_253_700)).toBe(42537); // 100 EUR → 425,37 PLN
    expect(convert(1, 4_500_000)).toBe(5); // 0,045 → 0,05
    expect(convert(1, 4_499_999)).toBe(4);
    expect(convert(12345, SAME)).toBe(12345);
  });

  it('stays exact for amounts far beyond Number precision of a product', () => {
    // 90 000 000 000,00 × 4,253799: the product does not fit in 2^53, BigInt keeps it exact.
    expect(convert(9_000_000_000_000, 4_253_799)).toBe(38_284_191_000_000);
  });
});

describe('convertShares: a foreign expense still adds up grosz for grosz', () => {
  it('100,00 EUR split in 3 at 4,2537', () => {
    const c = convertShares(10000, splitEqual(10000, ['a', 'b', 'c']), 4_253_700);
    // Exact: 3334 × 4,2537 = 141,818358; 3333 × 4,2537 = 141,775821 (twice). Total 425,37.
    expect(c.amount).toBe(42537);
    expect(c.shares).toEqual([
      { memberId: 'a', amount: 14182 },
      { memberId: 'b', amount: 14178 },
      { memberId: 'c', amount: 14177 },
    ]);
    expect(c.shares.reduce((x, s) => x + s.amount, 0)).toBe(42537);
  });
});

describe('a group with expenses in several currencies', () => {
  it('balances add up to zero and settling up brings everyone to zero', () => {
    const people = ['Ty', 'Ania', 'Bartek'];
    const entries = [
      // Group in PLN. Hotel in EUR, dinner in HUF, fuel in PLN.
      { paidBy: 'Ty', amount: 36000, shares: splitEqual(36000, people), rate: 4_253_700 },
      { paidBy: 'Ania', amount: 4_500_000, shares: splitEqual(4_500_000, people), rate: 10_812 },
      { paidBy: 'Bartek', amount: 21390, shares: splitEqual(21390, ['Ty', 'Bartek']) },
    ].map(inGroupCurrency);
    const b = balances(entries, people);
    expect([...b.values()].reduce((a, v) => a + v, 0)).toBe(0);
    const t = settleUp(b);
    expect([...applyTransfers(b, t).values()].every((v) => v === 0)).toBe(true);
    expect(t.length).toBeLessThanOrEqual(people.length - 1);
  });

  it('an entry in the group currency is unchanged', () => {
    const e = { paidBy: 'a', amount: 100, shares: [{ memberId: 'b', amount: 100 }] };
    expect(inGroupCurrency(e)).toEqual(e);
  });
});

describe('the same on every phone', () => {
  it('does not depend on the order the shares are kept in', () => {
    const shares = [
      { memberId: 'b', amount: 5000 },
      { memberId: 'a', amount: 5000 },
    ];
    const one = convertShares(10000, shares, 4_253_700).shares;
    const two = convertShares(10000, [...shares].reverse(), 4_253_700).shares;
    const byId = (x: { memberId: string; amount: number }[]) => Object.fromEntries(x.map((s) => [s.memberId, s.amount]));
    expect(byId(one)).toEqual(byId(two));
    expect(byId(one)).toEqual({ a: 21269, b: 21268 });
  });

  it('breaks identical remainder ties by member id regardless of input order', () => {
    const shares = [
      { memberId: 'zoe', amount: 1 },
      { memberId: 'amy', amount: 1 },
      { memberId: 'bob', amount: 0 },
    ];
    const forward = convertShares(2, shares, 1_500_000).shares;
    const reversed = convertShares(2, [...shares].reverse(), 1_500_000).shares;
    const byId = (x: { memberId: string; amount: number }[]) => Object.fromEntries(x.map((s) => [s.memberId, s.amount]));
    expect(byId(forward)).toEqual({ amy: 2, zoe: 1, bob: 0 });
    expect(byId(reversed)).toEqual(byId(forward));
  });
});
