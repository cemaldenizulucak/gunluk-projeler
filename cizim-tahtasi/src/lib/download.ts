/** Browser-only helpers for saving files. */
import { BACKGROUND, drawShape, type Theme } from './render';
import { sceneBounds, type Shape } from './shapes';

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Renders the board, cropped to its content, at 2× for a crisp PNG. Resolves null if the browser can't. */
export function renderPng(shapes: readonly Shape[], theme: Theme, scale = 2): Promise<Blob | null> {
  const box = sceneBounds(shapes, 24);
  if (!box) return Promise.resolve(null);
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(box.w * scale);
  canvas.height = Math.ceil(box.h * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.resolve(null);
  ctx.scale(scale, scale);
  ctx.translate(-box.x, -box.y);
  ctx.fillStyle = BACKGROUND[theme];
  ctx.fillRect(box.x, box.y, box.w, box.h);
  for (const s of shapes) drawShape(ctx, s, theme);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

export function timestamp(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`;
}
