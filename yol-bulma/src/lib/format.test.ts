import { describe, expect, it } from 'vitest';
import { formatCost, formatMs } from './format';

describe('format', () => {
  it('formats costs', () => {
    expect(formatCost(12)).toBe('12');
    expect(formatCost(6 + 3 * Math.SQRT2)).toBe('10.24');
  });
  it('formats durations', () => {
    expect(formatMs(0.2)).toBe('< 1 ms');
    expect(formatMs(3.456)).toBe('3.5 ms');
    expect(formatMs(42.7)).toBe('43 ms');
  });
});
