import { useEffect, useRef, useState } from 'react';

export type Colors = Record<'page' | 'panel' | 'line' | 'edge' | 'ink' | 'muted' | 'gain' | 'loss' | 'loss-soft' | 's1' | 's2' | 's3', string>;

/** Redraws after every render of its component, when its box changes size and when the theme changes. */
export function useCanvas(draw: (ctx: CanvasRenderingContext2D, width: number, height: number, colors: Colors) => void) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [, redraw] = useState(0);

  useEffect(() => {
    const canvas = ref.current!;
    const box = new ResizeObserver(() => setSize({ width: canvas.clientWidth, height: canvas.clientHeight }));
    box.observe(canvas);
    const theme = new MutationObserver(() => redraw((n) => n + 1));
    theme.observe(document.documentElement, { attributeFilter: ['class'] });
    void document.fonts?.ready.then(() => redraw((n) => n + 1));
    return () => { box.disconnect(); theme.disconnect(); };
  }, []);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d');
    if (!ctx || !size.width || !size.height) return;
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(size.width * ratio);
    canvas.height = Math.round(size.height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const style = getComputedStyle(canvas);
    const colors = new Proxy({} as Colors, { get: (_, name) => style.getPropertyValue(`--${String(name)}`) });
    ctx.font = `12px ${style.fontFamily}`;
    ctx.textBaseline = 'middle';
    draw(ctx, size.width, size.height, colors);
  });
  return { ref, ...size };
}

/** Round numbers inside [low, high], about `count` of them. */
export function ticks(low: number, high: number, count: number): number[] {
  const rough = (high - low) / Math.max(1, count);
  if (!(rough > 0) || !Number.isFinite(rough)) return [];
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].find((m) => m * power >= rough)! * power;
  const out = [];
  for (let i = Math.ceil(low / step); i * step <= high; i++) out.push(i * step);
  return out;
}
