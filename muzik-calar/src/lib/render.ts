/**
 * Canvas drawing for the three visual modes. Pure functions of (context, size, data, options),
 * so the animation loop stays small and each mode can be reasoned about on its own.
 */
import { colorAt } from './palettes';

export interface Frame {
  width: number;
  height: number;
  /** Smoothed band levels, 0–1. */
  bands: Float32Array;
  peaks: Float32Array | null;
  /** Time-domain samples, bytes centred on 128. */
  wave: Uint8Array;
  bass: number;
  /** 1 right after a beat, decaying to 0. */
  pulse: number;
  /** Seconds since the visual started, for slow rotation. */
  time: number;
  stops: string[];
  mirror: boolean;
}

/** Bar geometry shared by the bars mode and its tests: x position and width for bar i of n. */
export function barLayout(n: number, width: number, gapRatio = 0.25): { step: number; barW: number } {
  const step = width / Math.max(1, n);
  return { step, barW: Math.max(1, step * (1 - gapRatio)) };
}

/** Index order for mirror mode: the bass sits in the middle and highs spread out to both sides. */
export function mirrorOrder(n: number): number[] {
  const half = Math.ceil(n / 2);
  const left = Array.from({ length: half }, (_, i) => Math.floor(((half - 1 - i) * n) / half));
  const right = Array.from({ length: n - half }, (_, i) => Math.floor((i * n) / (n - half)));
  return [...left, ...right];
}

function background(ctx: CanvasRenderingContext2D, f: Frame) {
  ctx.clearRect(0, 0, f.width, f.height);
  if (f.pulse > 0.01) {
    const g = ctx.createRadialGradient(f.width / 2, f.height, 0, f.width / 2, f.height, Math.max(f.width, f.height) * 0.8);
    g.addColorStop(0, colorAt(f.stops, 0.5).replace(')', ` / ${(0.22 * f.pulse).toFixed(3)})`));
    g.addColorStop(1, 'rgb(0 0 0 / 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, f.width, f.height);
  }
}

export function drawBars(ctx: CanvasRenderingContext2D, f: Frame): void {
  background(ctx, f);
  const n = f.bands.length;
  const order = f.mirror ? mirrorOrder(n) : null;
  const { step, barW } = barLayout(n, f.width);
  const floor = f.height - 4;
  const maxH = f.height - 12;
  for (let i = 0; i < n; i++) {
    const b = order ? order[i]! : i;
    const v = f.bands[b] ?? 0;
    const h = Math.max(2, v * maxH);
    const x = i * step + (step - barW) / 2;
    ctx.fillStyle = colorAt(f.stops, b / Math.max(1, n - 1));
    ctx.beginPath();
    ctx.roundRect(x, floor - h, barW, h, Math.min(4, barW / 2));
    ctx.fill();
    const p = f.peaks?.[b];
    if (p !== undefined && p > 0.02) {
      ctx.globalAlpha = 0.85;
      ctx.fillRect(x, floor - p * maxH - 4, barW, 2);
      ctx.globalAlpha = 1;
    }
  }
}

export function drawWave(ctx: CanvasRenderingContext2D, f: Frame): void {
  background(ctx, f);
  const n = f.wave.length;
  if (!n) return;
  const mid = f.height / 2;
  const amp = f.height * 0.42 * (0.85 + f.bass * 0.3);
  const grad = ctx.createLinearGradient(0, 0, f.width, 0);
  f.stops.forEach((c, i) => grad.addColorStop(i / Math.max(1, f.stops.length - 1), c));

  // Faint centre line, then the trace twice: a wide soft pass as a glow and a crisp one on top.
  ctx.strokeStyle = 'rgb(148 163 184 / 0.18)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, mid);
  ctx.lineTo(f.width, mid);
  ctx.stroke();

  const trace = () => {
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * f.width;
      const y = mid + (((f.wave[i] ?? 128) - 128) / 128) * amp;
      if (i) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    }
    ctx.stroke();
  };
  ctx.strokeStyle = grad;
  ctx.lineJoin = 'round';
  ctx.globalAlpha = 0.25;
  ctx.lineWidth = 8;
  trace();
  ctx.globalAlpha = 1;
  ctx.lineWidth = 2.5;
  trace();
  if (f.mirror) {
    ctx.save();
    ctx.translate(0, f.height);
    ctx.scale(1, -1);
    ctx.globalAlpha = 0.35;
    trace();
    ctx.restore();
  }
}

export function drawRadial(ctx: CanvasRenderingContext2D, f: Frame): void {
  background(ctx, f);
  const n = f.bands.length;
  const cx = f.width / 2;
  const cy = f.height / 2;
  const size = Math.min(f.width, f.height);
  const r0 = size * (0.2 + 0.05 * f.bass + 0.03 * f.pulse);
  const len = size * 0.28;
  const spin = f.time * 0.15;
  // The spectrum runs bass → treble → bass twice around the circle (bass at top and bottom,
  // treble at the sides), so the strong low end does not make the shape lopsided.
  const spokes = n * 2;
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1.5, ((Math.PI * 2 * r0) / spokes) * 0.55);
  for (let s = 0; s < spokes; s++) {
    const u = ((s + 0.5) / spokes) * 4;
    const phase = u % 2;
    const b = Math.round((phase < 1 ? phase : 2 - phase) * (n - 1));
    const v = f.bands[b] ?? 0;
    const a = spin + (s / spokes) * Math.PI * 2 - Math.PI / 2;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    ctx.strokeStyle = colorAt(f.stops, b / Math.max(1, n - 1));
    ctx.beginPath();
    ctx.moveTo(cx + cos * r0, cy + sin * r0);
    ctx.lineTo(cx + cos * (r0 + 3 + v * len), cy + sin * (r0 + 3 + v * len));
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(cx, cy, r0 * 0.82, 0, Math.PI * 2);
  ctx.fillStyle = colorAt(f.stops, 0.5).replace(')', ` / ${(0.12 + 0.25 * f.pulse).toFixed(3)})`);
  ctx.fill();
}
