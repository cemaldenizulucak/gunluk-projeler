import { describe, expect, it } from 'vitest';
import { compact, monthYear, percent, relativeTime, toUrl } from './format';

describe('format', () => {
  it('compacts big numbers', () => {
    expect(compact(950)).toBe('950');
    expect(compact(1520)).toBe('1.5K');
    expect(compact(2_300_000)).toBe('2.3M');
  });

  it('formats shares', () => {
    expect(percent(0.5)).toBe('50%');
    expect(percent(0.001)).toBe('<1%');
    expect(percent(0)).toBe('0%');
  });

  it('describes time relative to now', () => {
    const now = Date.parse('2026-01-10T00:00:00Z');
    expect(relativeTime('2026-01-07T00:00:00Z', now)).toBe('3 days ago');
    expect(relativeTime('2025-01-01T00:00:00Z', now)).toBe('last year');
    expect(relativeTime(now + 5 * 60_000, now)).toBe('in 5 minutes');
    expect(relativeTime(now - 10_000, now)).toBe('10 seconds ago');
  });

  it('shows month and year in UTC', () => {
    expect(monthYear('2016-03-04T10:00:00Z')).toBe('March 2016');
  });

  it('turns a blog field into a safe link', () => {
    expect(toUrl('ada.example.com')).toBe('https://ada.example.com/');
    expect(toUrl('http://x.dev/path')).toBe('http://x.dev/path');
    expect(toUrl('  ')).toBeNull();
    expect(toUrl('javascript:alert(1)')).toBeNull();
  });
});
