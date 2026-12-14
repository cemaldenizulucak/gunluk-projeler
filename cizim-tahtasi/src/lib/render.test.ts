import { describe, expect, it } from 'vitest';
import { arrowHead, drawShape, resolveColor } from './render';
import type { Shape } from './shapes';

/** A fake 2D context that records every method call. */
function recorder() {
  const calls: string[] = [];
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (target, key: string) => (key in target ? target[key] : (...args: unknown[]) => calls.push(`${key}(${args.join(',')})`)),
    set: (target, key: string, value) => {
      target[key] = value;
      return true;
    },
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
}

describe('render', () => {
  it('resolves colour tokens per theme so ink stays readable', () => {
    expect(resolveColor('ink', 'light')).not.toBe(resolveColor('ink', 'dark'));
  });

  it('places arrowhead points behind the tip, on both sides', () => {
    const [l, r] = arrowHead({ x: 0, y: 0 }, { x: 100, y: 0 }, 10);
    expect(l.x).toBeLessThan(100);
    expect(r.x).toBeLessThan(100);
    expect(l.y).toBeCloseTo(-r.y);
  });

  it('draws an arrow as a shaft plus a two-sided head', () => {
    const { ctx, calls } = recorder();
    const s: Shape = { id: 'a', kind: 'arrow', color: 'blue', width: 2, a: { x: 0, y: 0 }, b: { x: 50, y: 0 } };
    drawShape(ctx, s, 'light');
    expect(calls.filter((c) => c.startsWith('lineTo'))).toHaveLength(3);
    expect(calls).toContain('stroke()');
  });

  it('fills boxes only when fill is on', () => {
    const box: Shape = { id: 'r', kind: 'rect', color: 'ink', width: 2, a: { x: 0, y: 0 }, b: { x: 10, y: 10 }, fill: false };
    const off = recorder();
    drawShape(off.ctx, box, 'dark');
    expect(off.calls).not.toContain('fill()');
    const on = recorder();
    drawShape(on.ctx, { ...box, fill: true }, 'dark');
    expect(on.calls).toContain('fill()');
  });
});
