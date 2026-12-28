import { diffLines, type Options } from './diff';
import { diffWords } from './inline';
import { hunkKey, mergeLines, moveProblem } from './merge';
import { createPatch } from './patch';
import { buildRows } from './rows';
import { decode, splitLines, toDoc, withEol } from './text';
import { tokenize } from './tokens';

const exact: Options = { ignoreSpaces: false, ignoreCase: false };
const marked = (pair: ReturnType<typeof diffWords>) =>
  pair?.map((side) => side.map((s) => (s.changed ? `[${s.text}]` : s.text)).join(''));

describe('word marks', () => {
  it('marks only the words that changed', () => {
    expect(marked(diffWords('Pay within 30 days.', 'Pay within 14 days.', exact)))
      .toEqual(['Pay within [30] days.', 'Pay within [14] days.']);
  });
  it('joins neighbouring changed words into one mark', () => {
    expect(marked(diffWords('send it by post today please', 'send it with email today please', exact)))
      .toEqual(['send it [by post] today please', 'send it [with email] today please']);
  });
  it('gives up on lines with nothing in common', () => {
    expect(diffWords('alpha beta gamma', 'one two three', exact)).toBeNull();
  });
  it('keeps letters of every language together', () => {
    expect(tokenize('ağaç-çilek 3x')).toEqual(['ağaç', '-', 'çilek', ' ', '3x']);
  });
  it('does not mark spaces that are ignored', () => {
    expect(marked(diffWords('f(a,b) + 1', 'f(a, b) + 2', { ...exact, ignoreSpaces: true })))
      .toEqual(['f(a,b) + [1]', 'f(a, b) + [2]']);
  });
});

describe('merge', () => {
  const a = ['1', 'old', '3', '4'];
  const b = ['1', 'new', '3', '4', '5'];
  const { hunks } = diffLines(a, b, exact);
  const [first, second] = hunks.map(hunkKey) as [string, string];

  it('uses the new version until something is chosen', () => {
    expect(mergeLines(a, b, hunks, {})).toEqual(b);
  });
  it('applies each choice separately', () => {
    expect(mergeLines(a, b, hunks, { [first]: 'old' })).toEqual(['1', 'old', '3', '4', '5']);
    expect(mergeLines(a, b, hunks, { [first]: 'both', [second]: 'old' })).toEqual(['1', 'old', 'new', '3', '4']);
  });
  it('notices when a moved block would be lost or doubled', () => {
    const block = 'a sentence that is long enough to follow';
    const diff = diffLines([block, 'x', 'y', 'z'], ['x', 'y', 'z', block], exact);
    const [from, to] = diff.hunks.map(hunkKey) as [string, string];
    const problem = (choices: Record<string, 'old' | 'new' | 'both'>) => moveProblem(diff.moves[0]!, diff.hunks, choices);
    expect(problem({})).toBeNull();
    expect(problem({ [from]: 'old' })).toBe('twice');
    expect(problem({ [to]: 'old' })).toBe('missing');
    expect(problem({ [from]: 'old', [to]: 'old' })).toBeNull();
  });
});

describe('rows', () => {
  const a = Array.from({ length: 30 }, (_, i) => `line ${i}`);
  const b = a.map((l, i) => (i === 15 ? 'line fifteen' : l));
  const { hunks } = diffLines(a, b, exact);
  const none = new Set<number>();

  it('folds long unchanged stretches and keeps three lines around a change', () => {
    const rows = buildRows(hunks, a.length, { layout: 'split', fold: true, opened: none });
    expect(rows[0]).toEqual({ type: 'fold', a: 0, b: 0, count: 12 });
    expect(rows.map((r) => r.type)).toEqual(['fold', 'same', 'same', 'same', 'head', 'split', 'same', 'same', 'same', 'fold']);
  });
  it('shows a fold that was opened, and everything when folding is off', () => {
    const opened = buildRows(hunks, a.length, { layout: 'split', fold: true, opened: new Set([0]) });
    expect(opened.filter((r) => r.type === 'same')).toHaveLength(18);
    expect(buildRows(hunks, a.length, { layout: 'unified', fold: false, opened: none })).toHaveLength(29 + 1 + 2);
  });
  it('lists every changed line exactly once in both layouts', () => {
    const [x, y] = [['p q r s', 'gone', 'k'], ['new', 'p q r t', 'k', 'end']];
    const d = diffLines(x, y, exact);
    const split = buildRows(d.hunks, x.length, { layout: 'split', fold: true, opened: none });
    expect(split.flatMap((r) => (r.type === 'split' && r.a >= 0 ? [r.a] : []))).toEqual([0, 1]);
    expect(split.flatMap((r) => (r.type === 'split' && r.b >= 0 ? [r.b] : []))).toEqual([0, 1, 3]);
    const unified = buildRows(d.hunks, x.length, { layout: 'unified', fold: true, opened: none });
    expect(unified.flatMap((r) => (r.type === 'new' ? [r.line] : []))).toEqual([0, 1, 3]);
  });
});

describe('patch', () => {
  it('writes a unified diff with context and line counts', () => {
    expect(createPatch('a.txt', '1\n2\n3\n4\n5\n', '1\n2\nthree\n4\n5\n6\n')).toBe(
      '--- a/a.txt\n+++ b/a.txt\n@@ -1,5 +1,6 @@\n 1\n 2\n-3\n+three\n 4\n 5\n+6\n');
  });
  it('marks a missing newline at the end and is empty for equal texts', () => {
    expect(createPatch('a', 'x\n', 'x')).toContain('-x\n+x\n\\ No newline at end of file\n');
    expect(createPatch('a', 'x\n', 'x\n')).toBe('');
  });
});

describe('text files', () => {
  const bytes = (...values: number[]) => new Uint8Array(values);
  it('remembers line endings and restores them', () => {
    const doc = toDoc('a', 'x\r\ny\r\n');
    expect(doc).toEqual({ name: 'a', text: 'x\ny\n', eol: 'CRLF' });
    expect(withEol(doc.text, doc.eol)).toBe('x\r\ny\r\n');
    expect(toDoc('a', 'x\r\ny\n').eol).toBe('mixed');
  });
  it('refuses binary files and falls back for old encodings', () => {
    expect(decode('p.png', bytes(137, 80, 0, 1))).toEqual({ error: 'p.png is not a text file.' });
    const old = decode('t.txt', bytes(0xfe, 0x69, 0xfe));
    expect(old).toMatchObject({ doc: { text: 'şiş' }, note: expect.stringContaining('Windows-1254') });
  });
  it('has no lines when empty', () => {
    expect(splitLines('')).toEqual([]);
    expect(splitLines('a\n')).toEqual(['a', '']);
  });
});
