export type PaletteId = 'aurora' | 'ember' | 'ocean' | 'mono';

export interface Palette {
  id: PaletteId;
  name: string;
  /** Gradient stops from low to high frequency. */
  stops: string[];
}

export const PALETTES: Palette[] = [
  { id: 'aurora', name: 'Aurora', stops: ['#22d3ee', '#a78bfa', '#f472b6'] },
  { id: 'ember', name: 'Ember', stops: ['#facc15', '#f97316', '#e11d48'] },
  { id: 'ocean', name: 'Ocean', stops: ['#34d399', '#06b6d4', '#3b82f6'] },
  { id: 'mono', name: 'Mono', stops: ['#cbd5e1', '#f8fafc'] },
];

export function getPalette(id: PaletteId): Palette {
  return PALETTES.find((p) => p.id === id) ?? PALETTES[0]!;
}

function parseHex(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? [...h].map((c) => c + c).join('') : h;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Colour at position t (0–1) along the palette, linearly interpolated in sRGB, as "rgb(r g b)". */
export function colorAt(stops: string[], t: number): string {
  if (!stops.length) return 'rgb(255 255 255)';
  const x = Math.min(1, Math.max(0, Number.isFinite(t) ? t : 0)) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(x));
  if (stops.length === 1) {
    const [r, g, b] = parseHex(stops[0]!);
    return `rgb(${r} ${g} ${b})`;
  }
  const f = x - i;
  const a = parseHex(stops[i]!);
  const b = parseHex(stops[i + 1]!);
  const mix = (k: 0 | 1 | 2) => Math.round(a[k] + (b[k] - a[k]) * f);
  return `rgb(${mix(0)} ${mix(1)} ${mix(2)})`;
}
