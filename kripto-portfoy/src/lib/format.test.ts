import { describe, expect, it } from 'vitest';
import { money, percent } from './format';

describe('format', () => {
  it('formats money with precision that fits the size', () => {
    expect(money(1234.5, 'usd')).toBe('$1,234.50');
    expect(money(0.5, 'usd')).toBe('$0.50');
    expect(money(0.001234, 'eur')).toBe('€0.001234');
    expect(money(250, 'usd', { sign: true })).toBe('+$250.00');
    expect(money(null, 'usd')).toBe('–');
  });
  it('formats percentages with a sign', () => {
    expect(percent(2.345)).toBe('+2.35%');
    expect(percent(-1)).toBe('-1.00%');
    expect(percent(null)).toBe('–');
  });
});
