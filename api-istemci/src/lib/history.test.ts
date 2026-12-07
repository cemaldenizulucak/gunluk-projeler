import { describe, expect, it } from 'vitest';
import { addToHistory, relativeTime, searchHistory } from './history';
import type { HistoryEntry } from './types';

const entry = (id: string, method: HistoryEntry['request']['method'], url: string, status: number | null): HistoryEntry => ({
  id,
  at: 0,
  status,
  timeMs: 10,
  request: { method, url, params: [], headers: [], bodyType: 'none', body: '' },
});

describe('history', () => {
  it('adds newest first and keeps the limit', () => {
    let list: HistoryEntry[] = [];
    for (let i = 0; i < 5; i++) list = addToHistory(list, entry(String(i), 'GET', `u${i}`, 200), 3);
    expect(list.map((e) => e.id)).toEqual(['4', '3', '2']);
  });

  it('searches method, URL and status with every word', () => {
    const list = [
      entry('1', 'POST', 'https://a.test/users', 201),
      entry('2', 'GET', 'https://a.test/users/9', 404),
      entry('3', 'GET', 'https://b.test', null),
    ];
    expect(searchHistory(list, 'post users').map((e) => e.id)).toEqual(['1']);
    expect(searchHistory(list, '404').map((e) => e.id)).toEqual(['2']);
    expect(searchHistory(list, 'error').map((e) => e.id)).toEqual(['3']);
    expect(searchHistory(list, '  ')).toHaveLength(3);
  });

  it('formats relative times', () => {
    const now = 10 * 86_400_000;
    expect(relativeTime(now - 5_000, now)).toBe('just now');
    expect(relativeTime(now - 5 * 60_000, now)).toBe('5 min ago');
    expect(relativeTime(now - 3 * 3_600_000, now)).toBe('3 h ago');
    expect(relativeTime(now - 86_400_000, now)).toBe('yesterday');
    expect(relativeTime(now - 4 * 86_400_000, now)).toBe('4 days ago');
  });
});
