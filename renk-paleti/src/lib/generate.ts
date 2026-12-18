import { hexToOklch, oklchToHex, type Oklch } from './color';

/** Deterministic PRNG (mulberry32) so tests and shared seeds are reproducible. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const HARMONIES = ['auto', 'analogous', 'complementary', 'triadic', 'split', 'monochrome', 'random'] as const;
export type Harmony = (typeof HARMONIES)[number];

export const HARMONY_LABELS: Record<Harmony, string> = {
  auto: 'Auto (surprise me)',
  analogous: 'Analogous',
  complementary: 'Complementary',
  triadic: 'Triadic',
  split: 'Split complementary',
  monochrome: 'Monochrome',
  random: 'Random',
};

export interface Slot {
  hex: string;
  locked: boolean;
}

const between = (rng: () => number, lo: number, hi: number) => lo + rng() * (hi - lo);

/** Hue offsets (degrees from the base hue) that each harmony draws from. */
function hueOffsets(h: Exclude<Harmony, 'auto' | 'random'>): number[] {
  switch (h) {
    case 'analogous':
      return [-40, -20, 0, 20, 40];
    case 'complementary':
      return [0, 180];
    case 'triadic':
      return [0, 120, 240];
    case 'split':
      return [0, 150, 210];
    case 'monochrome':
      return [0];
  }
}

/**
 * Builds the next palette. Locked slots are copied unchanged; the first locked colour
 * (if any) becomes the base hue so new colours harmonise with what the user kept.
 * Everything is generated in OKLCH, where equal steps look equal to the eye,
 * then mapped into sRGB.
 */
export function generatePalette(current: readonly Slot[], harmony: Harmony, rng: () => number): Slot[] {
  const mode: Exclude<Harmony, 'auto'> =
    harmony === 'auto' ? (HARMONIES.slice(1, -1)[Math.floor(rng() * 5)] as Exclude<Harmony, 'auto'>) : harmony;

  const anchor = current.find((s) => s.locked);
  const anchorLch: Oklch | null = anchor ? hexToOklch(anchor.hex) : null;
  const baseHue = anchorLch && anchorLch.c > 0.02 ? anchorLch.h : rng() * 360;
  const baseChroma = anchorLch ? Math.max(0.04, anchorLch.c) : between(rng, 0.08, 0.17);

  const free = current.map((s, i) => (s.locked ? -1 : i)).filter((i) => i >= 0);
  // Spread lightness across the free slots so a palette always has light and dark members,
  // then shuffle the order so it does not always read as a gradient.
  const lightness = free.map((_, k) => {
    const t = free.length === 1 ? rng() : k / (free.length - 1);
    return 0.28 + t * 0.66 + between(rng, -0.05, 0.05);
  });
  if (mode !== 'monochrome') shuffle(lightness, rng);

  const offsets = mode === 'random' ? null : hueOffsets(mode);
  const next = current.map((s) => ({ ...s }));
  free.forEach((slotIndex, k) => {
    const l = Math.min(0.97, Math.max(0.18, lightness[k]!));
    let h: number;
    let c: number;
    if (offsets === null) {
      h = rng() * 360;
      c = between(rng, 0.03, 0.2);
    } else {
      h = baseHue + offsets[k % offsets.length]! + between(rng, -8, 8);
      c = mode === 'monochrome' ? baseChroma * between(rng, 0.5, 1.1) : baseChroma * between(rng, 0.6, 1.3);
    }
    // Very light and very dark colours cannot hold much chroma; tame it so they stay pleasant.
    const edge = Math.min(l, 1 - l) * 2;
    c *= Math.min(1, 0.35 + edge);
    next[slotIndex] = { hex: oklchToHex({ l, c, h }), locked: false };
  });
  return next;
}

function shuffle<T>(arr: T[], rng: () => number) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j]!, arr[i]!];
  }
}

/** Shades from light to dark of one colour (same hue), for the detail panel. */
export function shadeScale(hex: string, steps = 9): string[] {
  const { c, h } = hexToOklch(hex);
  return Array.from({ length: steps }, (_, i) => {
    const l = 0.97 - (i / (steps - 1)) * 0.8;
    const edge = Math.min(l, 1 - l) * 2;
    return oklchToHex({ l, c: c * Math.min(1, 0.4 + edge), h });
  });
}
