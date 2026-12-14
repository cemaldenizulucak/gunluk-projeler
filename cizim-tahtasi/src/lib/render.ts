/** Draws shapes onto a 2D canvas context. */
import { normalizeBox, type ColorToken, type Point, type Shape } from './shapes';

export type Theme = 'light' | 'dark';

const PALETTE: Record<ColorToken, { light: string; dark: string }> = {
  ink: { light: '#1e293b', dark: '#f1f5f9' },
  red: { light: '#dc2626', dark: '#f87171' },
  orange: { light: '#ea580c', dark: '#fb923c' },
  green: { light: '#16a34a', dark: '#4ade80' },
  blue: { light: '#2563eb', dark: '#60a5fa' },
  violet: { light: '#7c3aed', dark: '#a78bfa' },
};

export const BACKGROUND: Record<Theme, string> = { light: '#ffffff', dark: '#0f172a' };

/** Colours are stored as tokens so "ink" stays readable when the theme flips. */
export function resolveColor(token: ColorToken, theme: Theme): string {
  return PALETTE[token][theme];
}

/** The two side points of an arrowhead at `b`, pointing away from `a`. */
export function arrowHead(a: Point, b: Point, size: number): [Point, Point] {
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  const spread = Math.PI / 7;
  return [
    { x: b.x - size * Math.cos(angle - spread), y: b.y - size * Math.sin(angle - spread) },
    { x: b.x - size * Math.cos(angle + spread), y: b.y - size * Math.sin(angle + spread) },
  ];
}

type Ctx = Pick<
  CanvasRenderingContext2D,
  | 'beginPath' | 'moveTo' | 'lineTo' | 'stroke' | 'fill' | 'rect' | 'ellipse' | 'closePath' | 'save' | 'restore'
  | 'strokeStyle' | 'fillStyle' | 'lineWidth' | 'lineCap' | 'lineJoin' | 'globalAlpha' | 'setLineDash' | 'strokeRect'
>;

export function drawShape(ctx: Ctx, s: Shape, theme: Theme): void {
  const color = resolveColor(s.color, theme);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = s.width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  switch (s.kind) {
    case 'pen': {
      const [first, ...rest] = s.points;
      if (!first) break;
      ctx.moveTo(first.x, first.y);
      if (rest.length === 0) ctx.lineTo(first.x + 0.01, first.y);
      for (const p of rest) ctx.lineTo(p.x, p.y);
      ctx.stroke();
      break;
    }
    case 'line':
    case 'arrow': {
      ctx.moveTo(s.a.x, s.a.y);
      ctx.lineTo(s.b.x, s.b.y);
      if (s.kind === 'arrow') {
        const [l, r] = arrowHead(s.a, s.b, 8 + s.width * 2);
        ctx.moveTo(l.x, l.y);
        ctx.lineTo(s.b.x, s.b.y);
        ctx.lineTo(r.x, r.y);
      }
      ctx.stroke();
      break;
    }
    case 'rect':
    case 'ellipse': {
      const r = normalizeBox(s.a, s.b);
      if (s.kind === 'rect') ctx.rect(r.x, r.y, r.w, r.h);
      else ctx.ellipse(r.x + r.w / 2, r.y + r.h / 2, r.w / 2, r.h / 2, 0, 0, Math.PI * 2);
      if (s.fill) {
        ctx.globalAlpha = 0.25;
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.stroke();
      break;
    }
  }
  ctx.restore();
}

export function drawSelection(ctx: Ctx, box: { x: number; y: number; w: number; h: number }, theme: Theme): void {
  ctx.save();
  ctx.strokeStyle = theme === 'dark' ? '#38bdf8' : '#0284c7';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 4]);
  ctx.strokeRect(box.x - 6, box.y - 6, box.w + 12, box.h + 12);
  ctx.restore();
}
