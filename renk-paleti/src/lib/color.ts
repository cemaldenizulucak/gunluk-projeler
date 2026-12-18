/**
 * Colour maths with no dependencies.
 * sRGB <-> linear RGB <-> OKLab <-> OKLCH, gamut mapping, WCAG 2.x contrast.
 * OKLab: Björn Ottosson, "A perceptual color space for image processing" (2020).
 */

export interface Rgb {
  r: number; // 0..255
  g: number;
  b: number;
}

export interface Oklch {
  l: number; // 0..1 perceived lightness
  c: number; // chroma, ~0..0.37 inside sRGB
  h: number; // hue in degrees 0..360
}

const HEX_RE = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** Accepts "#abc", "abc", "#aabbcc" or "aabbcc" (any case). Returns null when invalid. */
export function parseHex(input: string): Rgb | null {
  const m = HEX_RE.exec(input.trim());
  if (!m) return null;
  let h = m[1]!;
  if (h.length === 3) h = h.replace(/./g, (c) => c + c);
  const n = parseInt(h, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

/** Normalises any accepted hex spelling to lowercase "#rrggbb", or null. */
export function normalizeHex(input: string): string | null {
  const rgb = parseHex(input);
  return rgb ? rgbToHex(rgb) : null;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function rgbToHex({ r, g, b }: Rgb): string {
  return '#' + [r, g, b].map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
}

const toLinear = (v: number) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const fromLinear = (c: number) => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

export type Vec3 = [number, number, number];

export function rgbToLinear({ r, g, b }: Rgb): Vec3 {
  return [toLinear(r), toLinear(g), toLinear(b)];
}

export function linearToRgb([r, g, b]: Vec3): Rgb {
  return { r: fromLinear(r), g: fromLinear(g), b: fromLinear(b) };
}

export function linearToOklab([r, g, b]: Vec3): Vec3 {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

export function oklabToLinear([L, a, b]: Vec3): Vec3 {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

export function hexToOklab(hex: string): Vec3 {
  const rgb = parseHex(hex);
  if (!rgb) throw new Error(`Invalid hex colour: ${hex}`);
  return linearToOklab(rgbToLinear(rgb));
}

export function hexToOklch(hex: string): Oklch {
  const [l, a, b] = hexToOklab(hex);
  const c = Math.hypot(a, b);
  let h = (Math.atan2(b, a) * 180) / Math.PI;
  if (h < 0) h += 360;
  return { l, c, h: c < 1e-4 ? 0 : h };
}

function oklchToLinear({ l, c, h }: Oklch): Vec3 {
  const rad = (h * Math.PI) / 180;
  return oklabToLinear([l, c * Math.cos(rad), c * Math.sin(rad)]);
}

const EPS = 1e-6;
const inGamut = (v: Vec3) => v.every((x) => x >= -EPS && x <= 1 + EPS);

/**
 * Converts OKLCH to hex. Colours outside sRGB keep their lightness and hue
 * and lose chroma (binary search) until they fit: the usual CSS Color 4 approach,
 * which keeps the "feel" of the colour instead of clipping channels.
 */
export function oklchToHex(color: Oklch): string {
  const l = clamp(color.l, 0, 1);
  const h = ((color.h % 360) + 360) % 360;
  let c = Math.max(0, color.c);
  let lin = oklchToLinear({ l, c, h });
  if (!inGamut(lin)) {
    let lo = 0;
    let hi = c;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (inGamut(oklchToLinear({ l, c: mid, h }))) lo = mid;
      else hi = mid;
    }
    c = lo;
    lin = oklchToLinear({ l, c, h });
  }
  return rgbToHex(linearToRgb(lin.map((x) => clamp(x, 0, 1)) as Vec3));
}

/** WCAG 2.x relative luminance (0 = black, 1 = white). */
export function relativeLuminance(hex: string): number {
  const [r, g, b] = rgbToLinear(parseHex(hex) ?? { r: 0, g: 0, b: 0 });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two colours, 1..21. Order does not matter. */
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

export type WcagLevel = 'AAA' | 'AA' | 'AA Large' | 'Fail';

/** Level for normal text: AAA ≥ 7, AA ≥ 4.5, AA Large (18pt / 14pt bold) ≥ 3. */
export function wcagLevel(ratio: number): WcagLevel {
  // WCAG compares the unrounded ratio, so 4.49 fails AA.
  if (ratio >= 7) return 'AAA';
  if (ratio >= 4.5) return 'AA';
  if (ratio >= 3) return 'AA Large';
  return 'Fail';
}

/** Rounds down to 2 decimals so a displayed "4.50" never hides a failing 4.499. */
export function formatRatio(ratio: number): string {
  return (Math.floor(ratio * 100) / 100).toFixed(2);
}

/** Black or white, whichever reads better on `bg`. */
export function readableText(bg: string): '#000000' | '#ffffff' {
  return contrastRatio(bg, '#000000') >= contrastRatio(bg, '#ffffff') ? '#000000' : '#ffffff';
}

export function hexToRgbString(hex: string): string {
  const { r, g, b } = parseHex(hex) ?? { r: 0, g: 0, b: 0 };
  return `rgb(${r} ${g} ${b})`;
}

export function hexToOklchString(hex: string): string {
  const { l, c, h } = hexToOklch(hex);
  return `oklch(${(l * 100).toFixed(1)}% ${c.toFixed(3)} ${h.toFixed(1)})`;
}

/** Perceptual distance (Euclidean in OKLab). ~0.02 is barely noticeable. */
export function deltaE(a: string, b: string): number {
  const [l1, a1, b1] = hexToOklab(a);
  const [l2, a2, b2] = hexToOklab(b);
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
}
