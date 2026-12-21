import { formatAmount, formatNumber, parseAmount } from '@/money/money';

describe('parseAmount', () => {
  it.each([
    ['12', 1200],
    ['12,5', 1250],
    ['12.50', 1250],
    ['0,01', 1],
    ['1 200,00', 120000],
    ['1 200 zł', 120000],
    [' 7,99 ', 799],
  ])('%j → %d', (input, minor) => expect(parseAmount(input)).toBe(minor));

  it.each(['', 'abc', '1,234', '-5', '1.2.3', ','])('rejects %j', (input) => expect(parseAmount(input)).toBeNull());
});

describe('formatting', () => {
  it('formats Polish and English', () => {
    expect(formatNumber(123456, 'pl')).toBe('1 234,56');
    expect(formatNumber(123456, 'en')).toBe('1,234.56');
    expect(formatNumber(-5, 'pl')).toBe('-0,05');
    expect(formatAmount(1000, 'PLN')).toBe('10,00 PLN');
  });

  it('handles zero, trailing decimal separator, unsafe integers, and English currency formatting', () => {
    expect(parseAmount('0')).toBe(0);
    expect(parseAmount('12.')).toBe(1200);
    expect(parseAmount('9999999999999999')).toBeNull();
    expect(formatAmount(-123456, 'USD', 'en')).toBe('-1,234.56\u00a0USD');
  });
});
