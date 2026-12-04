// Pure, framework-free note logic. Everything here is unit tested.

export interface Note {
  id: string;
  body: string;
  pinned: boolean;
  createdAt: number;
  updatedAt: number;
  /** Derived from the body on every save so IndexedDB can index it. */
  tags: string[];
}

export const UNTITLED = 'Untitled note';

/** Removes inline Markdown syntax so a line reads as plain text. */
export function stripInline(text: string): string {
  return text
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1') // images
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1') // links
    .replace(/`([^`]*)`/g, '$1')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/(\*|_|~~)(.*?)\1/g, '$2')
    .trim();
}

/** Lines that are not inside a fenced code block. */
function proseLines(body: string): string[] {
  const out: string[] = [];
  let inFence = false;
  for (const line of body.split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (!inFence) out.push(line);
  }
  return out;
}

/** The first heading, or else the first non-empty line, as plain text. */
export function deriveTitle(body: string): string {
  for (const raw of proseLines(body)) {
    const line = raw
      .replace(/^\s{0,3}#{1,6}\s+/, '')
      .replace(/^\s*(?:[-*+]|\d+\.)\s+(?:\[[ xX]\]\s+)?/, '')
      .replace(/^\s*>\s?/, '');
    const text = stripInline(line);
    if (text) return text.length > 80 ? `${text.slice(0, 79)}…` : text;
  }
  return UNTITLED;
}

/** Hashtags like #work or #side-project, outside code and headings. */
export function extractTags(body: string): string[] {
  const tags = new Set<string>();
  for (const line of proseLines(body)) {
    const withoutCode = line.replace(/`[^`]*`/g, '').replace(/\]\([^)]*\)/g, ']');
    for (const m of withoutCode.matchAll(/(^|[\s(])#([\p{L}\p{N}][\p{L}\p{N}_-]*)/gu)) {
      const tag = m[2]!.toLowerCase();
      if (!/^\d+$/.test(tag)) tags.add(tag);
    }
  }
  return [...tags].sort((a, b) => a.localeCompare(b));
}

/** A short plain-text preview for the list, skipping the title line. */
export function excerpt(body: string, max = 120): string {
  const title = deriveTitle(body);
  const lines = proseLines(body)
    .map((l) => stripInline(l.replace(/^\s{0,3}#{1,6}\s+/, '').replace(/^\s*(?:[-*+>]|\d+\.)\s+(?:\[[ xX]\]\s+)?/, '')))
    .filter(Boolean);
  if (lines[0] === title || (title.endsWith('…') && lines[0]?.startsWith(title.slice(0, -1)))) lines.shift();
  const text = lines.join(' ').replace(/\s+/g, ' ').trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

export interface NoteStats {
  words: number;
  chars: number;
  minutes: number;
  tasksDone: number;
  tasksTotal: number;
}

export function noteStats(body: string): NoteStats {
  const words = body.replace(/^(\s*[-*+]\s+)\[[ xX]\]/gm, '$1').match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu)?.length ?? 0;
  const tasksTotal = body.match(/^\s*[-*+]\s+\[[ xX]\]/gm)?.length ?? 0;
  const tasksDone = body.match(/^\s*[-*+]\s+\[[xX]\]/gm)?.length ?? 0;
  return { words, chars: body.length, minutes: Math.max(1, Math.round(words / 220)), tasksDone, tasksTotal };
}

export function createNote(body = '', now = Date.now(), id = newId()): Note {
  return { id, body, pinned: false, createdAt: now, updatedAt: now, tags: extractTags(body) };
}

export function newId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `n-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Pinned first, then most recently edited. */
export function sortNotes(notes: readonly Note[]): Note[] {
  return [...notes].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);
}

export interface ParsedQuery {
  terms: string[];
  tags: string[];
}

/** "#work meeting notes" → tags: [work], terms: [meeting, notes] */
export function parseQuery(query: string): ParsedQuery {
  const terms: string[] = [];
  const tags: string[] = [];
  for (const token of query.toLowerCase().split(/\s+/).filter(Boolean)) {
    if (token.startsWith('#') && token.length > 1) tags.push(token.slice(1));
    else terms.push(token);
  }
  return { terms, tags };
}

/**
 * Filters and ranks notes. Every term must appear (title or body) and every
 * #tag must be on the note. Title hits rank higher; ties keep pinned/recent order.
 */
export function searchNotes(notes: readonly Note[], query: string): Note[] {
  const { terms, tags } = parseQuery(query);
  const sorted = sortNotes(notes);
  if (!terms.length && !tags.length) return sorted;
  const scored: { note: Note; score: number }[] = [];
  for (const note of sorted) {
    if (!tags.every((t) => note.tags.includes(t))) continue;
    const title = deriveTitle(note.body).toLowerCase();
    const body = note.body.toLowerCase();
    let score = 0;
    let ok = true;
    for (const term of terms) {
      if (title.includes(term)) score += 3;
      else if (body.includes(term)) score += 1;
      else {
        ok = false;
        break;
      }
    }
    if (ok) scored.push({ note, score });
  }
  // Array.prototype.sort is stable, so equal scores keep the pinned/recent order.
  return scored.sort((a, b) => b.score - a.score).map((s) => s.note);
}

/** Tag → number of notes, most used first. */
export function tagCounts(notes: readonly Note[]): [string, number][] {
  const counts = new Map<string, number>();
  for (const n of notes) for (const t of n.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

/** Adds or removes one #tag token in a search query. */
export function toggleTagInQuery(query: string, tag: string): string {
  const tokens = query.split(/\s+/).filter(Boolean);
  const key = `#${tag}`.toLowerCase();
  const has = tokens.some((t) => t.toLowerCase() === key);
  return (has ? tokens.filter((t) => t.toLowerCase() !== key) : [...tokens, `#${tag}`]).join(' ');
}

export function relativeTime(then: number, now = Date.now()): string {
  const s = Math.round((now - then) / 1000);
  if (s < 45) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  if (d < 7) return d === 1 ? 'yesterday' : `${d} days ago`;
  return new Date(then).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** A safe file name for exporting a note. */
export function fileNameFor(note: Pick<Note, 'body'>): string {
  const slug = deriveTitle(note.body)
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `${slug || 'note'}.md`;
}

// ---- Backup (JSON) -------------------------------------------------------

export const BACKUP_FORMAT = 'margin-notes/v1';

export interface Backup {
  format: typeof BACKUP_FORMAT;
  exportedAt: string;
  notes: Note[];
}

export function toBackup(notes: readonly Note[], now = new Date()): Backup {
  return { format: BACKUP_FORMAT, exportedAt: now.toISOString(), notes: sortNotes(notes) };
}

const MAX_BODY = 1_000_000;

/** Validates untrusted backup data. Invalid notes are dropped, not fatal. */
export function parseBackup(raw: unknown, now = Date.now()): { notes: Note[]; skipped: number } {
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && Array.isArray((raw as { notes?: unknown }).notes)
      ? (raw as { notes: unknown[] }).notes
      : null;
  if (!list) throw new Error('This file is not a Margin backup.');
  const notes: Note[] = [];
  const seen = new Set<string>();
  let skipped = 0;
  for (const item of list) {
    if (!item || typeof item !== 'object') {
      skipped++;
      continue;
    }
    const o = item as Record<string, unknown>;
    if (typeof o.body !== 'string' || o.body.length > MAX_BODY) {
      skipped++;
      continue;
    }
    let id = typeof o.id === 'string' && o.id.length <= 100 && o.id ? o.id : newId();
    if (seen.has(id)) id = newId();
    seen.add(id);
    const time = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= now + 864e5 ? v : now);
    const createdAt = time(o.createdAt);
    notes.push({
      id,
      body: o.body,
      pinned: o.pinned === true,
      createdAt,
      updatedAt: Math.max(createdAt, time(o.updatedAt)),
      tags: extractTags(o.body),
    });
  }
  return { notes, skipped };
}

export const WELCOME_NOTE = `# Welcome to Margin 👋

Margin is a **Markdown notebook that works offline**. Your notes live in this browser (IndexedDB), nothing is sent to a server.

## Try it
- [x] Open this app
- [ ] Write a note with a #idea tag
- [ ] Search with \`#idea\` to filter by tag
- [ ] Install it from the address bar and open it without internet

## Markdown cheatsheet
| You type | You get |
|---|---|
| \`**bold**\` | **bold** |
| \`_italic_\` | _italic_ |
| \`~~strike~~\` | ~~strike~~ |
| \`[link](https://example.com)\` | [link](https://example.com) |

> Tip: press **Alt + N** for a new note, **/** to search and **Ctrl + E** to switch between editor and preview.

\`\`\`ts
const saved = 'automatically, on every keystroke';
\`\`\`

#welcome #guide
`;
