import { comparable, diffLines, type Diff, type Options } from './diff';
import { myers } from './myers';
import { mergeLines, hunkKey } from './merge';
import { random } from '../lib/random';

const exact: Options = { ignoreSpaces: false, ignoreCase: false };
const lines = (text: string) => text.split('\n');

/** Length of the longest common subsequence, by the slow textbook table. */
function lcs(a: ArrayLike<number>, b: ArrayLike<number>) {
  const table = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      table[i]![j] = a[i] === b[j] ? table[i + 1]![j + 1]! + 1 : Math.max(table[i + 1]![j]!, table[i]![j + 1]!);
    }
  }
  return table[0]![0]!;
}
const kept = (list: Int32Array, marks: Uint8Array) => [...list].filter((_, i) => !marks[i]);

/** Every line outside the hunks must be equal, and hunks must be in order. */
function check(a: string[], b: string[], diff: Diff, options: Options) {
  let i = 0;
  let j = 0;
  for (const h of [...diff.hunks, { a0: a.length, a1: a.length, b0: b.length, b1: b.length, pairs: [] }]) {
    expect(h.a0 - i).toBe(h.b0 - j);
    while (i < h.a0) expect(comparable(a[i++]!, options)).toBe(comparable(b[j++]!, options));
    let last = [-1, -1];
    for (const [x, y] of h.pairs) {
      expect(x > last[0]! && y > last[1]! && x >= h.a0 && x < h.a1 && y >= h.b0 && y < h.b1).toBe(true);
      last = [x, y];
    }
    [i, j] = [h.a1, h.b1];
  }
}

describe('myers', () => {
  it('finds a longest common subsequence on random input', () => {
    const rnd = random(7);
    for (let run = 0; run < 1500; run++) {
      const symbols = 1 + Math.floor(rnd() * 6);
      const make = () => Int32Array.from({ length: Math.floor(rnd() * 24) }, () => Math.floor(rnd() * symbols));
      const [a, b] = [make(), make()];
      const marks = myers(a, b);
      expect(kept(a, marks.a)).toEqual(kept(b, marks.b));
      expect(kept(a, marks.a)).toHaveLength(lcs(a, b));
      expect(marks.minimal).toBe(true);
    }
  });

  it('stays correct when the search is cut short, and says so', () => {
    const rnd = random(3);
    let cut = 0;
    for (let run = 0; run < 300; run++) {
      const make = () => Int32Array.from({ length: 60 }, () => Math.floor(rnd() * 5));
      const [a, b] = [make(), make()];
      const marks = myers(a, b, 4);
      expect(kept(a, marks.a)).toEqual(kept(b, marks.b));
      if (!marks.minimal) cut++;
    }
    expect(cut).toBeGreaterThan(100);
  });
});

describe('diffLines', () => {
  it('reports nothing for equal texts and one hunk for an empty side', () => {
    expect(diffLines(['a', 'b'], ['a', 'b'], exact).hunks).toEqual([]);
    expect(diffLines([], [], exact).hunks).toEqual([]);
    expect(diffLines([], ['a', 'b'], exact).hunks).toMatchObject([{ a0: 0, a1: 0, b0: 0, b1: 2 }]);
  });

  it('keeps unchanged lines equal after sliding and pairing, on random texts', () => {
    const rnd = random(11);
    const words = ['', '', '}', '  }', 'const a = 1;', 'return total + 1;', '  if (ready) {', 'The quick brown fox jumps over it'];
    for (let run = 0; run < 1200; run++) {
      const make = () => Array.from({ length: Math.floor(rnd() * 16) }, () => words[Math.floor(rnd() * words.length)]!);
      const [a, b] = [make(), make()];
      const options = { ignoreSpaces: rnd() < 0.5, ignoreCase: rnd() < 0.5 };
      const diff = diffLines(a, b, options);
      check(a, b, diff, options);
      expect(mergeLines(a, b, diff.hunks, {})).toEqual(b);
      const allOld = Object.fromEntries(diff.hunks.map((h) => [hunkKey(h), 'old' as const]));
      if (!options.ignoreSpaces) expect(mergeLines(a, b, diff.hunks, allOld)).toEqual(a);
    }
  });

  it('shows an added function as the whole function, not from brace to brace', () => {
    const a = lines('one() {\n  x();\n}\n\ntwo() {\n  y();\n}');
    const b = lines('one() {\n  x();\n}\n\nmid() {\n  z();\n}\n\ntwo() {\n  y();\n}');
    const [hunk] = diffLines(a, b, exact).hunks;
    expect(b.slice(hunk!.b0, hunk!.b1)).toEqual(['mid() {', '  z();', '}', '']);
  });

  it('ignores spaces and letter case only when asked', () => {
    const a = ['if (a) {', 'Hello'];
    const b = ['if ( a ) {', 'hello'];
    expect(diffLines(a, b, exact).hunks).toHaveLength(1);
    expect(diffLines(a, b, { ignoreSpaces: true, ignoreCase: false }).hunks).toMatchObject([{ a0: 1, a1: 2 }]);
    expect(diffLines(a, b, { ignoreSpaces: true, ignoreCase: true }).hunks).toEqual([]);
  });

  it('pairs an edited line with its new version when lines were added around it', () => {
    const a = ['const total = price * count;'];
    const b = ['// tax included', 'const rate = 1.2;', 'const total = price * count * rate;'];
    expect(diffLines(a, b, exact).hunks[0]!.pairs).toEqual([[0, 2]]);
  });

  it('recognises a moved block, even with new indentation', () => {
    const block = ['function parseDate(text) {', '  return new Date(text);', '}'];
    const rest = ['alpha line', 'beta line', 'gamma line', 'delta line'];
    const { moves } = diffLines([...block, ...rest], [...rest, ...block.map((l) => `  ${l}`)], exact);
    expect(moves).toEqual([{ a: 0, b: 4, length: 3, from: 0, to: 1 }]);
  });

  it('does not call a short coincidence a move', () => {
    const { moves } = diffLines(['}', 'a', 'b', 'c'], ['a', 'b', 'c', '}'], exact);
    expect(moves).toEqual([]);
  });

  it('compares 60,000 shuffled lines without hanging', () => {
    const rnd = random(5);
    const a = Array.from({ length: 60_000 }, (_, i) => `row ${i}`);
    const b = a.map((line) => ({ line, k: rnd() })).sort((x, y) => x.k - y.k).map((x) => x.line);
    const started = performance.now();
    const diff = diffLines(a, b, exact);
    expect(performance.now() - started).toBeLessThan(12_000);
    expect(diff.minimal).toBe(false);
    expect(mergeLines(a, b, diff.hunks, {})).toEqual(b);
  });
});
