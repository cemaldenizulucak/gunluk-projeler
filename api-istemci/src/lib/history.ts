import type { HistoryEntry } from './types';

export const HISTORY_LIMIT = 50;

/** Adds an entry to the top of the history and keeps at most `limit` entries. */
export function addToHistory(list: HistoryEntry[], entry: HistoryEntry, limit = HISTORY_LIMIT): HistoryEntry[] {
  return [entry, ...list].slice(0, limit);
}

/** Matches on method, URL and status, e.g. "post users" or "404". Every word must match. */
export function searchHistory(list: HistoryEntry[], query: string): HistoryEntry[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return list;
  return list.filter((e) => {
    const hay = `${e.request.method} ${e.request.url} ${e.status ?? 'error'}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

export function relativeTime(at: number, now: number): string {
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 45) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d === 1 ? 'yesterday' : `${d} days ago`;
}
