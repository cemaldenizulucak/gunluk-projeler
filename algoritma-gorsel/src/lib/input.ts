export type Pattern = 'random' | 'nearly' | 'reversed' | 'few';

export const PATTERNS: { id: Pattern; label: string }[] = [
  { id: 'random', label: 'Random' },
  { id: 'nearly', label: 'Nearly sorted' },
  { id: 'reversed', label: 'Reversed' },
  { id: 'few', label: 'Few unique' },
];

export const MIN_SIZE = 5;
export const MAX_SIZE = 100;
export const MAX_VALUE = 999;

export function isPattern(v: unknown): v is Pattern {
  return PATTERNS.some((p) => p.id === v);
}

/** mulberry32: tiny seeded PRNG, so the same seed always gives the same array (shareable links, fair races). */
export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomSeed(): number {
  return Math.floor(Math.random() * 1_000_000);
}

export function makeInput(pattern: Pattern, size: number, seed: number): number[] {
  const n = clamp(Math.round(size), MIN_SIZE, MAX_SIZE);
  const r = rng(seed);
  const int = (lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
  switch (pattern) {
    case 'random':
      return Array.from({ length: n }, () => int(5, 100));
    case 'few': {
      const levels = [20, 45, 70, 95];
      return Array.from({ length: n }, () => levels[int(0, 3)]!);
    }
    case 'reversed':
    case 'nearly': {
      // Evenly spread values with a little jitter so bars differ visibly.
      const asc = Array.from({ length: n }, (_, i) => Math.round(5 + (95 * (i + 1)) / n));
      if (pattern === 'reversed') return asc.reverse();
      const swaps = Math.max(1, Math.round(n * 0.06));
      for (let k = 0; k < swaps; k++) {
        const i = int(0, n - 2);
        [asc[i], asc[i + 1]] = [asc[i + 1]!, asc[i]!];
      }
      return asc;
    }
  }
}

export type ParseResult = { ok: true; values: number[] } | { ok: false; error: string };

/** Parses "5, 3 8 1" style input typed by the user. */
export function parseCustom(text: string): ParseResult {
  const parts = text.split(/[\s,;]+/).filter(Boolean);
  if (parts.length === 0) return { ok: false, error: 'Type some numbers, e.g. 5, 3, 8, 1.' };
  const values: number[] = [];
  for (const p of parts) {
    if (!/^\d+$/.test(p)) return { ok: false, error: `"${p}" is not a whole number.` };
    const v = Number(p);
    if (v < 1 || v > MAX_VALUE) return { ok: false, error: `${v} is out of range: use 1 to ${MAX_VALUE}.` };
    values.push(v);
  }
  if (values.length < 2) return { ok: false, error: 'Enter at least 2 numbers.' };
  if (values.length > MAX_SIZE) return { ok: false, error: `Up to ${MAX_SIZE} numbers (you entered ${values.length}).` };
  return { ok: true, values };
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}
