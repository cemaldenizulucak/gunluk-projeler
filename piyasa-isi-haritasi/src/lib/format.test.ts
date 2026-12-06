import { describe, expect, it } from 'vitest';
import { formatAgo, formatCompact, formatPct, formatPrice } from './format';

describe('format', () => {
  it('formats percentages with a sign', () => {
    expect(formatPct(2.345)).toBe('+2.35%');
    expect(formatPct(-1)).toBe('−1.00%');
    expect(formatPct(null)).toBe('–');
  });
  it('picks decimals by price size', () => {
    expect(formatPrice(104321.5, 'usd')).toBe('$104,322');
    expect(formatPrice(0.000012345, 'usd')).toBe('$0.00001235');
    expect(formatPrice(null, 'usd')).toBe('–');
  });
  it('formats big numbers compactly', () => {
    expect(formatCompact(1_234_000_000, 'usd')).toBe('$1.23B');
  });
  it('says how long ago', () => {
    expect(formatAgo(3000)).toBe('just now');
    expect(formatAgo(42_000)).toBe('42s ago');
    expect(formatAgo(5 * 60_000)).toBe('5 min ago');
  });
});
