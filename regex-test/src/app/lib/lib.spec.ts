import { analyze, cleanError, compile, jsSnippet, lineCol, normalizeFlags, runRegex, segments } from './engine';
import { explain } from './explain';
import { PRESETS } from './presets';
import { DEFAULT_STATE, fromHash, parseState, toHash } from './state';

const ok = (r: ReturnType<typeof runRegex>) => {
  if (!r.ok) throw new Error(r.error);
  return r;
};

describe('engine', () => {
  it('normalizes flags: known only, once each, canonical order', () => {
    expect(normalizeFlags('yggiZx')).toBe('giy');
    expect(normalizeFlags('')).toBe('');
  });

  it('finds every match with positions when g is on', () => {
    const r = ok(runRegex('\\d+', 'g', 'a1 b22 c333'));
    expect(r.matches.map((m) => [m.value, m.start, m.end])).toEqual([
      ['1', 1, 2],
      ['22', 4, 6],
      ['333', 8, 11],
    ]);
  });

  it('finds only the first match without g', () => {
    const r = ok(runRegex('\\d+', '', 'a1 b22'));
    expect(r.matches).toHaveLength(1);
    expect(r.matches[0].value).toBe('1');
  });

  it('respects i, m and s flags', () => {
    expect(ok(runRegex('abc', 'g', 'ABC abc')).matches).toHaveLength(1);
    expect(ok(runRegex('abc', 'gi', 'ABC abc')).matches).toHaveLength(2);
    expect(ok(runRegex('^x', 'g', 'x\nx')).matches).toHaveLength(1);
    expect(ok(runRegex('^x', 'gm', 'x\nx')).matches).toHaveLength(2);
    expect(ok(runRegex('a.b', '', 'a\nb')).matches).toHaveLength(0);
    expect(ok(runRegex('a.b', 's', 'a\nb')).matches).toHaveLength(1);
  });

  it('sticky flag only matches at lastIndex', () => {
    expect(ok(runRegex('a', 'gy', 'aab a')).matches).toHaveLength(2);
  });

  it('reports numbered and named groups with spans, including unmatched ones', () => {
    const r = ok(runRegex('(?<y>\\d{4})-(\\d\\d)(x)?', 'g', 'on 2026-12!'));
    expect(r.groupCount).toBe(3);
    const [y, mm, x] = r.matches[0].groups;
    expect(y).toEqual({ index: 1, name: 'y', value: '2026', start: 3, end: 7 });
    expect(mm).toEqual({ index: 2, name: undefined, value: '12', start: 8, end: 10 });
    expect(x.value).toBeUndefined();
    expect(x.start).toBe(-1);
  });

  it('counts groups but ignores non-capturing groups, lookarounds and escaped parens', () => {
    const r = ok(runRegex('(?=a)(?:a)(?<!c)\\((b)[(]', '', 'a(b('));
    expect(r.groupCount).toBe(1);
    expect(r.matches[0].groups[0].value).toBe('b');
  });

  it('does not loop forever on zero-length matches', () => {
    const r = ok(runRegex('x*', 'g', 'abc'));
    expect(r.matches).toHaveLength(4);
    expect(r.matches.every((m) => m.value === '')).toBe(true);
  });

  it('steps over surrogate pairs for zero-length matches in unicode mode', () => {
    const r = ok(runRegex('(?:)', 'gu', '😀a'));
    expect(r.matches.map((m) => m.start)).toEqual([0, 2, 3]);
  });

  it('caps the number of matches and says so', () => {
    const r = ok(runRegex('.', 'g', 'abcdef', 3));
    expect(r.matches).toHaveLength(3);
    expect(r.truncated).toBe(true);
  });

  it('returns a clean error for invalid patterns', () => {
    const r = runRegex('(a', 'g', 'a');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).not.toContain('Invalid regular expression: /');
    expect(compile('[', '').ok).toBe(false);
    expect(cleanError(new SyntaxError('Invalid regular expression: /(/d: Unterminated group'))).toBe(
      'Unterminated group',
    );
  });

  it('treats an empty pattern as "no matches yet"', () => {
    expect(ok(runRegex('', 'g', 'abc')).matches).toEqual([]);
  });

  it('analyze builds a replace preview with numbered and named groups', () => {
    const a = analyze({ pattern: '(?<y>\\d{4})-(\\d\\d)', flags: 'g', text: '2026-12 and 2027-01', replacement: '$2/$<y>' });
    expect(a.replaced).toBe('12/2026 and 01/2027');
    expect(analyze({ pattern: 'a', flags: '', text: 'a', replacement: null }).replaced).toBeNull();
    expect(analyze({ pattern: '(', flags: '', text: 'a', replacement: 'x' }).replaced).toBeNull();
  });

  it('splits text into highlight segments', () => {
    const text = 'a1b22';
    const segs = segments(text, ok(runRegex('\\d+', 'g', text)).matches);
    expect(segs).toEqual([
      { text: 'a', match: null },
      { text: '1', match: 0 },
      { text: 'b', match: null },
      { text: '22', match: 1 },
    ]);
    expect(segments('ab', ok(runRegex('^', '', 'ab')).matches)[0]).toEqual({ text: '', match: 0, empty: true });
  });

  it('converts offsets to line and column', () => {
    expect(lineCol('ab\ncd', 0)).toEqual({ line: 1, col: 1 });
    expect(lineCol('ab\ncd', 4)).toEqual({ line: 2, col: 2 });
  });

  it('writes a JavaScript snippet that escapes slashes', () => {
    expect(jsSnippet('a/b', 'gi', null)).toContain('const re = /a\\/b/gi;');
    expect(jsSnippet('a/b', 'gi', null)).toContain('matchAll');
    expect(jsSnippet('x', '', null)).toContain('re.exec(text)');
    expect(jsSnippet('x', 'g', '$1"')).toContain('text.replace(re, "$1\\"")');
    expect(jsSnippet('(', 'g', null)).toBe('');
  });
});

describe('explain', () => {
  const brief = (p: string, f = '') => explain(p, f).map((t) => [t.kind, t.raw]);

  it('breaks a pattern into tokens with nesting depth', () => {
    const t = explain('^(?<year>\\d{4})-x+$');
    expect(t.map((x) => x.raw)).toEqual(['^', '(?<year>', '\\d', '{4}', ')', '-', 'x', '+', '$']);
    expect(t[1].desc).toContain('named "year"');
    expect(t[2].depth).toBe(1);
    expect(t[3].desc).toBe('exactly 4 times, as many as possible');
  });

  it('binds a quantifier to the last character of a literal run', () => {
    expect(brief('abc+')).toEqual([
      ['literal', 'ab'],
      ['literal', 'c'],
      ['quantifier', '+'],
    ]);
  });

  it('describes lazy quantifiers, ranges and lookarounds', () => {
    expect(explain('a*?')[1].desc).toContain('lazy');
    expect(explain('a{2,}')[1].desc).toContain('2 or more');
    expect(explain('a{2,5}')[1].desc).toContain('between 2 and 5');
    expect(explain('(?!x)')[0].desc).toContain('NOT followed');
    expect(explain('(?<=x)')[0].desc).toContain('preceded by');
  });

  it('describes character classes, including negated ones', () => {
    expect(explain('[a-z0-9_]')[0].desc).toBe('one character from: a–z, 0–9, _');
    expect(explain('[^\\s,]')[0].desc).toContain('NOT');
    expect(explain('[^\\s,]')[0].desc).toContain('whitespace');
  });

  it('changes meaning with flags', () => {
    expect(explain('.', '')[0].desc).toContain('except a line break');
    expect(explain('.', 's')[0].desc).toContain('including line breaks');
    expect(explain('^', 'm')[0].desc).toBe('start of a line');
    expect(explain('a', 'i')[0].desc).toContain('any case');
  });

  it('numbers groups and explains backreferences and alternation', () => {
    const t = explain('(a)|(b)\\2\\k<n>');
    expect(t.find((x) => x.raw === '(' && x.desc.includes('#2'))).toBeTruthy();
    expect(t.find((x) => x.raw === '\\2')?.kind).toBe('backref');
    expect(t.find((x) => x.raw === '\\k<n>')?.desc).toContain('"n"');
    expect(t.find((x) => x.raw === '|')?.kind).toBe('alternation');
  });

  it('handles unicode escapes and escaped metacharacters', () => {
    expect(explain('\\p{L}', 'u')[0].desc).toContain('category L');
    expect(explain('\\u{1F600}', 'u')[0].desc).toContain('U+1F600');
    expect(explain('\\.')[0]).toMatchObject({ kind: 'literal', desc: 'the character "." (escaped)' });
  });
});

describe('presets', () => {
  it.each(PRESETS.map((p) => [p.name, p] as const))('%s compiles and matches its sample', (_n, p) => {
    const r = ok(runRegex(p.pattern, p.flags, p.sample));
    expect(r.matches.length).toBeGreaterThan(0);
  });

  it('have unique ids', () => {
    expect(new Set(PRESETS.map((p) => p.id)).size).toBe(PRESETS.length);
  });

  it('ISO date example rewrites valid dates only', () => {
    const p = PRESETS.find((x) => x.id === 'iso-date')!;
    const a = analyze({ pattern: p.pattern, flags: p.flags, text: p.sample, replacement: p.replacement ?? null });
    expect(a.replaced).toContain('19.12.2026');
    expect(a.replaced).toContain('2026-13-01');
  });
});

describe('state', () => {
  it('round-trips through a share hash', () => {
    const s = { ...DEFAULT_STATE, text: 'a & b = c\n#1', replaceOn: true, replacement: '$1&' };
    expect(fromHash(toHash(s))).toEqual(s);
    expect(toHash({ ...s, replaceOn: false })).not.toContain('r=');
  });

  it('rejects broken or empty input', () => {
    expect(fromHash('')).toBeNull();
    expect(fromHash('#t=only-text')).toBeNull();
    expect(parseState(null)).toBeNull();
    expect(parseState({ pattern: 1, text: 'x' })).toBeNull();
  });

  it('sanitizes flags and types', () => {
    expect(parseState({ pattern: 'a', text: 'b', flags: 'gzg', replaceOn: 'yes' })).toEqual({
      pattern: 'a',
      flags: 'g',
      text: 'b',
      replacement: '',
      replaceOn: false,
    });
  });
});
