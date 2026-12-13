import {
  convert,
  crossRate,
  currencyCodes,
  currencyName,
  formatMoney,
  formatRate,
  parseAmount,
  plainNumber,
  RateTable,
} from './money';

const table: RateTable = {
  base: 'EUR',
  date: '2026-12-11',
  rates: { USD: 1.08, GBP: 0.85, JPY: 162, TRY: 37.8 },
};

describe('parseAmount', () => {
  it.each([
    ['100', 100],
    ['1,234.56', 1234.56],
    ['1.234,56', 1234.56],
    ['1 000', 1000],
    ['12,5', 12.5],
    ['1,234', 1234],
    ['0,123', 0.123],
    ['1.234.567', 1234567],
    ['.5', 0.5],
    ['0', 0],
  ])('reads %s as %d', (raw, value) => {
    expect(parseAmount(raw)).toEqual({ ok: true, value });
  });

  it('treats empty input as "no amount" without an error', () => {
    expect(parseAmount('   ')).toEqual({ ok: false, error: null });
  });

  it('rejects negatives, words and huge numbers with a message', () => {
    expect(parseAmount('-5')).toEqual({ ok: false, error: 'Amount must be positive' });
    expect(parseAmount('abc').ok).toBe(false);
    expect(parseAmount('1.2.3,4.5').ok).toBe(false);
    expect(parseAmount('5000000000000')).toEqual({ ok: false, error: 'That amount is too large' });
  });
});

describe('crossRate', () => {
  it('uses the base directly and divides for cross pairs', () => {
    expect(crossRate(table, 'EUR', 'USD')).toBe(1.08);
    expect(crossRate(table, 'USD', 'EUR')).toBeCloseTo(1 / 1.08, 10);
    expect(crossRate(table, 'USD', 'TRY')).toBeCloseTo(35, 10);
    expect(crossRate(table, 'GBP', 'JPY')).toBeCloseTo(162 / 0.85, 10);
  });

  it('returns 1 for the same currency and undefined for unknown codes', () => {
    expect(crossRate(table, 'TRY', 'TRY')).toBe(1);
    expect(crossRate(table, 'USD', 'XYZ')).toBeUndefined();
  });

  it('round-trips: A→B→A is 1', () => {
    expect(crossRate(table, 'GBP', 'TRY')! * crossRate(table, 'TRY', 'GBP')!).toBeCloseTo(1, 12);
  });
});

describe('formatting', () => {
  it('formats money with the currency decimals', () => {
    expect(formatMoney(1234.5, 'USD')).toBe('$1,234.50');
    expect(formatMoney(1234.5, 'JPY')).toBe('¥1,235');
    expect(formatMoney(0.0004, 'USD')).toBe('$0.0004');
  });

  it('formats rates with sensible precision', () => {
    expect(formatRate(1.084213)).toBe('1.0842');
    expect(formatRate(157.321)).toBe('157.32');
    expect(formatRate(0.00612345)).toBe('0.0061235');
    expect(formatRate(Number.NaN)).toBe('–');
  });

  it('gives a plain number for copying', () => {
    expect(plainNumber(1234.567)).toBe('1234.57');
    expect(plainNumber(0.000123)).toBe('0.0001230');
    expect(plainNumber(0)).toBe('0');
  });

  it('lists codes with the base and names them from Intl', () => {
    expect(currencyCodes(table)).toEqual(['EUR', 'GBP', 'JPY', 'TRY', 'USD']);
    expect(currencyName('JPY')).toBe('Japanese Yen');
    expect(convert(10, 1.5)).toBe(15);
  });
});
