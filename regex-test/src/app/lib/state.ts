import { normalizeFlags } from './engine';

/** Everything the user typed. Saved to localStorage and encoded in share links. */
export interface TesterState {
  pattern: string;
  flags: string;
  text: string;
  replacement: string;
  replaceOn: boolean;
}

export const DEFAULT_STATE: TesterState = {
  pattern: String.raw`\b(?<year>\d{4})-(?<month>\d{2})-(?<day>\d{2})\b`,
  flags: 'g',
  text: 'Sprint starts 2026-12-21 and the demo is on 2027-01-08.\nInvoices dated 2026-11-30 are overdue.',
  replacement: '$<day>.$<month>.$<year>',
  replaceOn: false,
};

const MAX_TEXT = 200_000;

/** Validates unknown data (storage, URL) into a safe state; null if unusable. */
export function parseState(data: unknown): TesterState | null {
  if (typeof data !== 'object' || data === null) return null;
  const d = data as Record<string, unknown>;
  if (typeof d['pattern'] !== 'string' || typeof d['text'] !== 'string') return null;
  return {
    pattern: d['pattern'].slice(0, 5000),
    flags: normalizeFlags(typeof d['flags'] === 'string' ? d['flags'] : ''),
    text: d['text'].slice(0, MAX_TEXT),
    replacement: typeof d['replacement'] === 'string' ? d['replacement'].slice(0, 5000) : '',
    replaceOn: d['replaceOn'] === true,
  };
}

/** "#p=…&f=g&t=…" – readable, and URLSearchParams handles the escaping. */
export function toHash(s: TesterState): string {
  const q = new URLSearchParams({ p: s.pattern, f: s.flags, t: s.text });
  if (s.replaceOn) q.set('r', s.replacement);
  return '#' + q.toString();
}

export function fromHash(hash: string): TesterState | null {
  const raw = hash.replace(/^#/, '');
  if (!raw) return null;
  const q = new URLSearchParams(raw);
  const pattern = q.get('p');
  if (pattern === null) return null;
  const r = q.get('r');
  return parseState({
    pattern,
    flags: q.get('f') ?? '',
    text: q.get('t') ?? '',
    replacement: r ?? '',
    replaceOn: r !== null,
  });
}
