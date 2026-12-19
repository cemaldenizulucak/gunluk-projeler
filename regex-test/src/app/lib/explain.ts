/**
 * Turns a JavaScript regex into a flat list of explained tokens, e.g.
 * `(\d{4})-` → group #1 start, "a digit", "exactly 4 times", group end, literal "-".
 * A small hand-written scanner: linear time, safe to run on every keystroke.
 */

export type TokenKind =
  | 'literal'
  | 'escape'
  | 'class'
  | 'any'
  | 'anchor'
  | 'group'
  | 'groupEnd'
  | 'quantifier'
  | 'alternation'
  | 'backref';

export interface Token {
  kind: TokenKind;
  raw: string;
  desc: string;
  /** Nesting depth (inside how many groups). */
  depth: number;
}

const ESCAPES: Record<string, string> = {
  d: 'a digit (0–9)',
  D: 'any character except a digit',
  w: 'a word character (letter, digit or _)',
  W: 'any character except a word character',
  s: 'a whitespace character (space, tab, line break…)',
  S: 'any character except whitespace',
  b: 'a word boundary',
  B: 'a position that is not a word boundary',
  n: 'a line feed (new line)',
  r: 'a carriage return',
  t: 'a tab',
  v: 'a vertical tab',
  f: 'a form feed',
  '0': 'a NUL character',
};

export function explain(pattern: string, flags = ''): Token[] {
  const tokens: Token[] = [];
  const dotAll = flags.includes('s');
  const multi = flags.includes('m');
  const icase = flags.includes('i');
  let depth = 0;
  let groupNo = 0;
  let i = 0;

  const push = (kind: TokenKind, raw: string, desc: string, d = depth) => tokens.push({ kind, raw, desc, depth: d });

  while (i < pattern.length) {
    const ch = pattern[i];

    if (ch === '\\') {
      const { raw, desc, kind } = readEscape(pattern, i);
      push(kind, raw, desc);
      i += raw.length;
      continue;
    }

    if (ch === '[') {
      const end = classEnd(pattern, i);
      const raw = pattern.slice(i, end);
      push('class', raw, describeClass(raw, icase));
      i = end;
      continue;
    }

    if (ch === '(') {
      let raw = '(';
      let desc: string;
      if (pattern.startsWith('(?:', i)) {
        raw = '(?:';
        desc = 'start of a non-capturing group';
      } else if (pattern.startsWith('(?=', i)) {
        raw = '(?=';
        desc = 'lookahead: followed by…';
      } else if (pattern.startsWith('(?!', i)) {
        raw = '(?!';
        desc = 'negative lookahead: NOT followed by…';
      } else if (pattern.startsWith('(?<=', i)) {
        raw = '(?<=';
        desc = 'lookbehind: preceded by…';
      } else if (pattern.startsWith('(?<!', i)) {
        raw = '(?<!';
        desc = 'negative lookbehind: NOT preceded by…';
      } else if (pattern.startsWith('(?<', i)) {
        const close = pattern.indexOf('>', i);
        raw = pattern.slice(i, close + 1);
        groupNo++;
        desc = `start of capture group #${groupNo} named "${raw.slice(3, -1)}"`;
      } else {
        groupNo++;
        desc = `start of capture group #${groupNo}`;
      }
      push('group', raw, desc);
      depth++;
      i += raw.length;
      continue;
    }

    if (ch === ')') {
      depth = Math.max(0, depth - 1);
      push('groupEnd', ')', 'end of group');
      i++;
      continue;
    }

    if (ch === '|') {
      push('alternation', '|', 'OR: match the part before or the part after');
      i++;
      continue;
    }

    if (ch === '.') {
      push('any', '.', dotAll ? 'any character, including line breaks' : 'any character except a line break');
      i++;
      continue;
    }

    if (ch === '^') {
      push('anchor', '^', multi ? 'start of a line' : 'start of the text');
      i++;
      continue;
    }
    if (ch === '$') {
      push('anchor', '$', multi ? 'end of a line' : 'end of the text');
      i++;
      continue;
    }

    const q = readQuantifier(pattern, i);
    if (q) {
      // A quantifier binds to the single previous atom: split a literal run.
      const prev = tokens[tokens.length - 1];
      if (prev && prev.kind === 'literal' && [...prev.raw].length > 1) {
        const chars = [...prev.raw];
        const last = chars.pop() as string;
        prev.raw = chars.join('');
        prev.desc = literalDesc(prev.raw, icase);
        push('literal', last, literalDesc(last, icase), prev.depth);
      }
      push('quantifier', q.raw, q.desc);
      i += q.raw.length;
      continue;
    }

    // Plain character: merge into the previous literal run.
    const cp = String.fromCodePoint(pattern.codePointAt(i) as number);
    const prev = tokens[tokens.length - 1];
    if (prev && prev.kind === 'literal' && prev.depth === depth) {
      prev.raw += cp;
      prev.desc = literalDesc(prev.raw, icase);
    } else {
      push('literal', cp, literalDesc(cp, icase));
    }
    i += cp.length;
  }
  return tokens;
}

function literalDesc(text: string, icase: boolean): string {
  const shown = text === ' ' ? 'a space' : `"${text}"`;
  const base = [...text].length === 1 ? `the character ${shown}` : `the text ${shown}`;
  return icase && /[a-z]/i.test(text) ? `${base} (any case)` : base;
}

function readEscape(p: string, i: number): { raw: string; desc: string; kind: TokenKind } {
  const c = p[i + 1];
  if (c === undefined) return { raw: '\\', desc: 'a lone backslash (invalid)', kind: 'escape' };
  if (c in ESCAPES) {
    const kind: TokenKind = c === 'b' || c === 'B' ? 'anchor' : 'escape';
    return { raw: '\\' + c, desc: ESCAPES[c], kind };
  }
  if (c === 'x') {
    const raw = p.slice(i, i + 4);
    return { raw, desc: `the character with hex code ${raw.slice(2)}`, kind: 'escape' };
  }
  if (c === 'u') {
    if (p[i + 2] === '{') {
      const close = p.indexOf('}', i);
      const raw = p.slice(i, close + 1);
      return { raw, desc: `the Unicode character U+${raw.slice(3, -1).toUpperCase()}`, kind: 'escape' };
    }
    const raw = p.slice(i, i + 6);
    return { raw, desc: `the Unicode character U+${raw.slice(2).toUpperCase()}`, kind: 'escape' };
  }
  if ((c === 'p' || c === 'P') && p[i + 2] === '{') {
    const close = p.indexOf('}', i);
    const raw = p.slice(i, close + 1);
    const prop = raw.slice(3, -1);
    return {
      raw,
      desc: `${c === 'P' ? 'a character NOT in' : 'a character in'} the Unicode category ${prop}`,
      kind: 'escape',
    };
  }
  if (c === 'k' && p[i + 2] === '<') {
    const close = p.indexOf('>', i);
    const raw = p.slice(i, close + 1);
    return { raw, desc: `the same text as group "${raw.slice(3, -1)}" matched`, kind: 'backref' };
  }
  if (c === 'c' && /[a-z]/i.test(p[i + 2] ?? '')) {
    return { raw: p.slice(i, i + 3), desc: `the control character Ctrl+${p[i + 2].toUpperCase()}`, kind: 'escape' };
  }
  if (/[1-9]/.test(c)) {
    const raw = /^\\[1-9]\d*/.exec(p.slice(i))?.[0] ?? '\\' + c;
    return { raw, desc: `the same text as group #${raw.slice(1)} matched`, kind: 'backref' };
  }
  return { raw: '\\' + c, desc: `the character "${c}" (escaped)`, kind: 'literal' };
}

function classEnd(p: string, start: number): number {
  let i = start + 1;
  if (p[i] === '^') i++;
  if (p[i] === ']') i++; // "[]]" style is not JS, but stay safe
  for (; i < p.length; i++) {
    if (p[i] === '\\') i++;
    else if (p[i] === ']') return i + 1;
  }
  return p.length;
}

function describeClass(raw: string, icase: boolean): string {
  const negated = raw.startsWith('[^');
  const body = raw.slice(negated ? 2 : 1, raw.endsWith(']') ? -1 : undefined);
  if (body === '') return negated ? 'any character' : 'nothing (empty set never matches)';
  const parts: string[] = [];
  let i = 0;
  while (i < body.length) {
    let item: string;
    if (body[i] === '\\') {
      const esc = readEscape(body, i);
      item = esc.raw;
      parts.push(ESCAPES[esc.raw[1]] ?? esc.raw);
      i += item.length;
      continue;
    }
    const cp = String.fromCodePoint(body.codePointAt(i) as number);
    i += cp.length;
    if (body[i] === '-' && i + 1 < body.length) {
      const to = String.fromCodePoint(body.codePointAt(i + 1) as number);
      parts.push(`${cp}–${to}`);
      i += 1 + to.length;
    } else {
      parts.push(cp === ' ' ? 'space' : cp);
    }
  }
  const list = parts.join(', ');
  const suffix = icase ? ' (any case)' : '';
  return negated ? `one character that is NOT: ${list}${suffix}` : `one character from: ${list}${suffix}`;
}

function readQuantifier(p: string, i: number): { raw: string; desc: string } | null {
  let raw: string;
  let desc: string;
  const c = p[i];
  if (c === '*') {
    raw = '*';
    desc = 'zero or more times';
  } else if (c === '+') {
    raw = '+';
    desc = 'one or more times';
  } else if (c === '?') {
    raw = '?';
    desc = 'optional (zero or one time)';
  } else if (c === '{') {
    const m = /^\{(\d+)(,(\d*))?\}/.exec(p.slice(i));
    if (!m) return null;
    raw = m[0];
    const min = Number(m[1]);
    if (m[2] === undefined) desc = `exactly ${min} time${min === 1 ? '' : 's'}`;
    else if (m[3] === '') desc = `${min} or more times`;
    else desc = `between ${min} and ${m[3]} times`;
  } else {
    return null;
  }
  if (p[i + raw.length] === '?') {
    raw += '?';
    desc += ', as few as possible (lazy)';
  } else if (raw !== '?') {
    desc += ', as many as possible';
  }
  return { raw, desc };
}
