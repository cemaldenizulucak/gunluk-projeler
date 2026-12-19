/**
 * Pure regex engine helpers: compile, collect matches with group positions,
 * replace preview and highlight segments. No Angular here, so it runs the same
 * in the Web Worker, in unit tests and as the main-thread fallback.
 */

/** Flags the UI lets the user toggle. `d` (indices) is always added internally. */
export const FLAGS = ['g', 'i', 'm', 's', 'u', 'y'] as const;
export type Flag = (typeof FLAGS)[number];

export const FLAG_INFO: Record<Flag, { name: string; hint: string }> = {
  g: { name: 'global', hint: 'Find every match, not just the first' },
  i: { name: 'ignore case', hint: 'Letters match in upper and lower case' },
  m: { name: 'multiline', hint: '^ and $ match at the start and end of each line' },
  s: { name: 'dotAll', hint: '. also matches line breaks' },
  u: { name: 'unicode', hint: 'Full Unicode: code points, \\p{…} classes, stricter syntax' },
  y: { name: 'sticky', hint: 'Match only at lastIndex (no scanning ahead)' },
};

export interface GroupMatch {
  /** 1-based group number. */
  index: number;
  name?: string;
  /** undefined when the group did not take part in the match. */
  value: string | undefined;
  start: number;
  end: number;
}

export interface Match {
  /** 0-based position in the match list. */
  index: number;
  value: string;
  start: number;
  end: number;
  groups: GroupMatch[];
}

export type RunResult =
  | { ok: true; matches: Match[]; truncated: boolean; groupCount: number; ms: number }
  | { ok: false; error: string };

export interface AnalyzeRequest {
  pattern: string;
  flags: string;
  text: string;
  /** null = replace mode off. */
  replacement: string | null;
  limit?: number;
}

export interface Analysis {
  run: RunResult;
  replaced: string | null;
}

export const DEFAULT_LIMIT = 1000;

/** Keeps only known flags, each once, in canonical order. */
export function normalizeFlags(flags: string): string {
  return FLAGS.filter((f) => flags.includes(f)).join('');
}

export function compile(pattern: string, flags: string): { ok: true; re: RegExp } | { ok: false; error: string } {
  try {
    return { ok: true, re: new RegExp(pattern, normalizeFlags(flags) + 'd') };
  } catch (e) {
    return { ok: false, error: cleanError(e) };
  }
}

/** "Invalid regular expression: /(/d: Unterminated group" → "Unterminated group". */
export function cleanError(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  const m = /^Invalid regular expression: \/.*\/[a-z]*: (.*)$/s.exec(msg);
  return m ? m[1] : msg;
}

export function runRegex(pattern: string, flags: string, text: string, limit = DEFAULT_LIMIT): RunResult {
  const t0 = now();
  if (pattern === '') return { ok: true, matches: [], truncated: false, groupCount: 0, ms: 0 };
  const compiled = compile(pattern, flags);
  if (!compiled.ok) return compiled;
  const re = compiled.re;
  const groupCount = countGroups(re);
  const names = groupNamesByIndex(re, groupCount);
  const matches: Match[] = [];
  let truncated = false;
  const unicode = re.unicode;

  if (!re.global) {
    const m = re.exec(text);
    if (m) matches.push(toMatch(m, 0, names));
  } else {
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      if (matches.length >= limit) {
        truncated = true;
        break;
      }
      matches.push(toMatch(m, matches.length, names));
      // Zero-length match: step forward or exec would loop forever.
      if (m[0] === '') re.lastIndex = advance(text, re.lastIndex, unicode);
    }
  }
  return { ok: true, matches, truncated, groupCount, ms: now() - t0 };
}

export function analyze(req: AnalyzeRequest): Analysis {
  const run = runRegex(req.pattern, req.flags, req.text, req.limit ?? DEFAULT_LIMIT);
  let replaced: string | null = null;
  if (req.replacement !== null && run.ok && req.pattern !== '') {
    const c = compile(req.pattern, req.flags);
    if (c.ok) replaced = req.text.replace(c.re, req.replacement);
  }
  return { run, replaced };
}

export interface Segment {
  text: string;
  /** Match index, or null for plain text. */
  match: number | null;
  /** True for a zero-length match marker. */
  empty?: boolean;
}

/** Splits text into plain and matched pieces for highlighting. Matches must be in order. */
export function segments(text: string, matches: readonly Match[]): Segment[] {
  const out: Segment[] = [];
  let pos = 0;
  for (const m of matches) {
    if (m.start < pos) continue;
    if (m.start > pos) out.push({ text: text.slice(pos, m.start), match: null });
    if (m.end === m.start) out.push({ text: '', match: m.index, empty: true });
    else out.push({ text: text.slice(m.start, m.end), match: m.index });
    pos = m.end;
  }
  if (pos < text.length) out.push({ text: text.slice(pos), match: null });
  return out;
}

/** Line and column (1-based) of a string offset, for the match list. */
export function lineCol(text: string, offset: number): { line: number; col: number } {
  let line = 1;
  let last = -1;
  for (let i = 0; i < offset && i < text.length; i++) {
    if (text.charCodeAt(i) === 10) {
      line++;
      last = i;
    }
  }
  return { line, col: offset - last };
}

/** A ready-to-paste JavaScript snippet for the current pattern. */
export function jsSnippet(pattern: string, flags: string, replacement: string | null): string {
  const c = compile(pattern, flags);
  if (!c.ok || pattern === '') return '';
  const f = normalizeFlags(flags);
  const literal = `/${c.re.source}/${f}`;
  const lines = [`const re = ${literal};`];
  if (replacement !== null) {
    lines.push(`const result = text.replace(re, ${JSON.stringify(replacement)});`);
  } else if (f.includes('g')) {
    lines.push('for (const m of text.matchAll(re)) {', '  console.log(m.index, m[0], m.groups);', '}');
  } else {
    lines.push('const m = re.exec(text);', 'if (m) console.log(m.index, m[0], m.groups);');
  }
  return lines.join('\n');
}

function toMatch(m: RegExpExecArray, index: number, names: (string | undefined)[]): Match {
  const indices = m.indices ?? [];
  const groups: GroupMatch[] = [];
  for (let g = 1; g < m.length; g++) {
    const span = indices[g];
    groups.push({ index: g, name: names[g], value: m[g], start: span?.[0] ?? -1, end: span?.[1] ?? -1 });
  }
  return { index, value: m[0], start: m.index, end: m.index + m[0].length, groups };
}

/** Number of capturing groups, read from the engine itself (no parsing needed). */
function countGroups(re: RegExp): number {
  const probe = new RegExp(`${re.source}|`, re.flags.replace(/[gy]/g, ''));
  return (probe.exec('') ?? ['']).length - 1;
}

/**
 * Maps group numbers to names. The pattern already compiled, so a light scan
 * (skip escapes and [classes], count "(" that capture) is exact.
 */
function groupNamesByIndex(re: RegExp, count: number): (string | undefined)[] {
  const names: (string | undefined)[] = new Array(count + 1).fill(undefined);
  if (!/\(\?<[^=!]/.test(re.source)) return names;
  let n = 0;
  const src = re.source;
  let inClass = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (ch === '\\') {
      i++;
      continue;
    }
    if (inClass) {
      if (ch === ']') inClass = false;
      continue;
    }
    if (ch === '[') inClass = true;
    else if (ch === '(') {
      if (src[i + 1] !== '?') n++;
      else if (src[i + 2] === '<' && src[i + 3] !== '=' && src[i + 3] !== '!') {
        n++;
        const close = src.indexOf('>', i + 3);
        names[n] = src.slice(i + 3, close);
      }
    }
  }
  return names;
}

function advance(text: string, i: number, unicode: boolean): number {
  if (unicode && i < text.length) {
    const c = text.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff && i + 1 < text.length) {
      const d = text.charCodeAt(i + 1);
      if (d >= 0xdc00 && d <= 0xdfff) return i + 2;
    }
  }
  return i + 1;
}

function now(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}
