import { addDays, parseIsoDate, toIsoDate } from './dates';
import { Priority } from './types';

export interface QuickAddResult {
  title: string;
  priority: Priority;
  due: string | null;
  tags: string[];
}

const PRIORITY_WORDS: Record<string, Priority> = {
  '1': 'high',
  h: 'high',
  high: 'high',
  '2': 'medium',
  m: 'medium',
  med: 'medium',
  medium: 'medium',
  '3': 'low',
  l: 'low',
  low: 'low',
};

const WEEKDAY_INDEX: Record<string, number> = {
  sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6,
};

/** Resolve the word after "@" to a date, relative to `today` (YYYY-MM-DD). */
export function resolveDueWord(word: string, today: string): string | null {
  const w = word.toLowerCase();
  if (w === 'today' || w === 'tod') return today;
  if (w === 'tomorrow' || w === 'tom') return addDays(today, 1);
  if (w === 'nextweek') return addDays(today, 7);
  const rel = /^\+(\d{1,3})([dw]?)$/.exec(w);
  if (rel) return addDays(today, Number(rel[1]) * (rel[2] === 'w' ? 7 : 1));
  const wd = WEEKDAY_INDEX[w.slice(0, 3)];
  if (wd !== undefined && /^[a-z]+$/.test(w)) {
    // Next occurrence of that weekday; "@fri" on a Friday means next Friday.
    const now = parseIsoDate(today)!.getDay();
    return addDays(today, ((wd - now + 7) % 7) || 7);
  }
  if (parseIsoDate(w)) return w;
  return null;
}

/**
 * Parse a one-line task like "Send report !high @fri #work".
 * Tokens that do not resolve (e.g. "@someday") stay in the title, so nothing typed is lost.
 */
export function parseQuickAdd(text: string, today: string = toIsoDate(new Date())): QuickAddResult {
  let priority: Priority = 'none';
  let due: string | null = null;
  const tags: string[] = [];
  const words: string[] = [];

  for (const token of text.trim().split(/\s+/).filter(Boolean)) {
    if (token.length > 1 && token[0] === '!') {
      const p = PRIORITY_WORDS[token.slice(1).toLowerCase()];
      if (p) {
        priority = p;
        continue;
      }
    }
    if (token.length > 1 && token[0] === '@') {
      const d = resolveDueWord(token.slice(1), today);
      if (d) {
        due = d;
        continue;
      }
    }
    if (/^#[\p{L}\p{N}_-]+$/u.test(token)) {
      const tag = token.slice(1).toLowerCase();
      if (!tags.includes(tag)) tags.push(tag);
      continue;
    }
    words.push(token);
  }
  return { title: words.join(' '), priority, due, tags };
}
