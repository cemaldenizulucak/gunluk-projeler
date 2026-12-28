import { myers } from './myers';
import { intern, isSpace, tokenize } from './tokens';

export interface Options {
  ignoreSpaces: boolean;
  ignoreCase: boolean;
}

/** Lines a0..a1 of the old text became lines b0..b1 of the new text (ends excluded). */
export interface Hunk {
  a0: number;
  a1: number;
  b0: number;
  b1: number;
  /** Old and new lines that are versions of each other, in order. */
  pairs: [number, number][];
}

/** A block that was removed in one hunk and added in another. */
export interface Move {
  a: number;
  b: number;
  length: number;
  from: number;
  to: number;
}

export interface Diff {
  hunks: Hunk[];
  moves: Move[];
  minimal: boolean;
}

export const comparable = (line: string, { ignoreSpaces, ignoreCase }: Options) => {
  const text = ignoreSpaces ? line.replace(/\s+/g, '') : line;
  return ignoreCase ? text.toLowerCase() : text;
};

export function diffLines(a: string[], b: string[], options: Options): Diff {
  const key = (line: string) => comparable(line, options);
  const [idsA, idsB] = intern(a.map(key), b.map(key)) as [Int32Array, Int32Array];
  const marks = myers(idsA, idsB);

  const hunks: Hunk[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (!marks.a[i] && !marks.b[j] && i < a.length && j < b.length) { i++; j++; continue; }
    const [a0, b0] = [i, j];
    while (i < a.length && marks.a[i]) i++;
    while (j < b.length && marks.b[j]) j++;
    hunks.push({ a0, a1: i, b0, b1: j, pairs: [] });
  }

  hunks.forEach((hunk, h) => {
    const roomUp = hunk.a0 - (hunks[h - 1]?.a1 ?? 0);
    const roomDown = (hunks[h + 1]?.a0 ?? a.length) - hunk.a1;
    // One unchanged line stays between two hunks, so they remain separate.
    const up = h > 0 ? roomUp - 1 : roomUp;
    const down = h < hunks.length - 1 ? roomDown - 1 : roomDown;
    if (hunk.a0 === hunk.a1) slide(hunk, idsB, b, hunk.b0, hunk.b1, up, down);
    else if (hunk.b0 === hunk.b1) slide(hunk, idsA, a, hunk.a0, hunk.a1, up, down);
  });

  const moves = findMoves(a, b, hunks);
  const movedA = new Set<number>();
  const movedB = new Set<number>();
  for (const move of moves) {
    for (let k = 0; k < move.length; k++) {
      movedA.add(move.a + k);
      movedB.add(move.b + k);
    }
  }
  for (const hunk of hunks) hunk.pairs = pairLines(a, b, hunk, movedA, movedB);
  return { hunks, moves, minimal: marks.minimal };
}

/**
 * An added block often fits in several places: the closing brace before it and
 * its own last line are the same text. All positions are equally short, so take
 * the one that starts where a person would say the block starts.
 */
function slide(hunk: Hunk, ids: Int32Array, lines: string[], start: number, end: number, up: number, down: number) {
  let lowest = 0;
  while (-lowest < up && ids[start + lowest - 1] === ids[end + lowest - 1]) lowest--;
  let highest = 0;
  while (highest < down && ids[start + highest] === ids[end + highest]) highest++;

  let best = 0;
  let bestScore = -Infinity;
  for (let shift = lowest; shift <= highest; shift++) {
    const score = boundary(lines, start + shift) + boundary(lines, end + shift);
    if (score >= bestScore) [best, bestScore] = [shift, score];
  }
  hunk.a0 += best;
  hunk.a1 += best;
  hunk.b0 += best;
  hunk.b1 += best;
}

/** How natural it is to cut the text before this line: little indentation, an empty line above. */
function boundary(lines: string[], at: number): number {
  const line = lines[at];
  if (at === 0 || line === undefined) return 0;
  const above = lines[at - 1]!;
  const indent = line.trim() === '' ? 40 : Math.min(line.length - line.trimStart().length, 40);
  const closes = /^\s*([)}\]]|end\b|<\/)/.test(line);
  return -indent - (closes ? 2 : 0) + (above.trim() === '' ? 1.5 : 0);
}

const lettersIn = (line: string) => line.match(/[\p{L}\p{N}]/gu)?.length ?? 0;

/** Shorter blocks, such as a lone bracket, match by accident. */
const MIN_MOVED_LETTERS = 20;

function findMoves(a: string[], b: string[], hunks: Hunk[]): Move[] {
  // Indentation often changes when code moves, so it is not compared.
  const places = new Map<string, number[]>();
  const hunkOfB = new Map<number, number>();
  hunks.forEach((hunk, h) => {
    for (let j = hunk.b0; j < hunk.b1; j++) {
      hunkOfB.set(j, h);
      const text = b[j]!.trim();
      if (text === '') continue;
      const list = places.get(text);
      if (list) list.push(j);
      else places.set(text, [j]);
    }
  });

  const used = new Set<number>();
  const moves: Move[] = [];
  hunks.forEach((hunk, from) => {
    let i = hunk.a0;
    while (i < hunk.a1) {
      const candidates = places.get(a[i]!.trim()) ?? [];
      let best = { b: -1, length: 0, letters: 0 };
      for (const start of candidates.slice(0, 50)) {
        const to = hunkOfB.get(start)!;
        if (to === from) continue;
        const end = hunks[to]!.b1;
        let length = 0;
        let letters = 0;
        while (i + length < hunk.a1 && start + length < end && !used.has(start + length)
          && a[i + length]!.trim() === b[start + length]!.trim()) {
          letters += lettersIn(a[i + length]!);
          length++;
        }
        while (length > 0 && a[i + length - 1]!.trim() === '') length--;
        if (letters > best.letters) best = { b: start, length, letters };
      }
      if (best.letters < MIN_MOVED_LETTERS) { i++; continue; }
      for (let k = 0; k < best.length; k++) used.add(best.b + k);
      moves.push({ a: i, b: best.b, length: best.length, from, to: hunkOfB.get(best.b)! });
      i += best.length;
    }
  });
  return moves;
}

/** Below this share of common words, two lines are different lines and not versions of one line. */
const MIN_SIMILARITY = 0.45;

/** Matches old and new lines of a hunk so that the total similarity is highest and the order is kept. */
function pairLines(a: string[], b: string[], hunk: Hunk, movedA: Set<number>, movedB: Set<number>): [number, number][] {
  const left = range(hunk.a0, hunk.a1).filter((i) => !movedA.has(i) && a[i]!.trim() !== '');
  const right = range(hunk.b0, hunk.b1).filter((j) => !movedB.has(j) && b[j]!.trim() !== '');
  if (left.length === 0 || right.length === 0) return [];
  const wordsA = left.map((i) => wordCounts(a[i]!));
  const wordsB = right.map((j) => wordCounts(b[j]!));

  if (left.length * right.length > 40_000) {
    // Too many combinations: compare lines at the same position only.
    return left.slice(0, right.length)
      .map((i, k): [number, number, number] => [i, right[k]!, similarity(wordsA[k]!, wordsB[k]!)])
      .filter(([, , s]) => s >= MIN_SIMILARITY)
      .map(([i, j]) => [i, j]);
  }

  const width = right.length + 1;
  const score = new Float64Array((left.length + 1) * width);
  const same = new Float64Array(left.length * right.length);
  for (let i = left.length - 1; i >= 0; i--) {
    for (let j = right.length - 1; j >= 0; j--) {
      const s = similarity(wordsA[i]!, wordsB[j]!);
      same[i * right.length + j] = s;
      const paired = s >= MIN_SIMILARITY ? s + score[(i + 1) * width + j + 1]! : 0;
      score[i * width + j] = Math.max(paired, score[(i + 1) * width + j]!, score[i * width + j + 1]!);
    }
  }
  const pairs: [number, number][] = [];
  for (let i = 0, j = 0; i < left.length && j < right.length;) {
    const s = same[i * right.length + j]!;
    if (s >= MIN_SIMILARITY && score[i * width + j] === s + score[(i + 1) * width + j + 1]!) pairs.push([left[i++]!, right[j++]!]);
    else if (score[i * width + j] === score[(i + 1) * width + j]) i++;
    else j++;
  }
  return pairs;
}

interface Words {
  counts: Map<string, number>;
  total: number;
}

function wordCounts(line: string): Words {
  const counts = new Map<string, number>();
  let total = 0;
  for (const token of tokenize(line.slice(0, 2000))) {
    if (isSpace(token)) continue;
    // Words say more about a line than its punctuation.
    const weight = /[\p{L}\p{N}]/u.test(token) ? 3 : 1;
    counts.set(token, (counts.get(token) ?? 0) + weight);
    total += weight;
  }
  return { counts, total };
}

function similarity(a: Words, b: Words): number {
  if (a.total + b.total === 0) return 0;
  let common = 0;
  for (const [word, count] of a.counts) common += Math.min(count, b.counts.get(word) ?? 0);
  return (2 * common) / (a.total + b.total);
}

const range = (from: number, to: number) => Array.from({ length: to - from }, (_, k) => from + k);
