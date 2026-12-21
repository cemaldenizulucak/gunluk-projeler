import { barLayout, drawBars, drawRadial, drawWave, mirrorOrder, type Frame } from './render';

describe('barLayout', () => {
  it('fills the width with a gap between bars', () => {
    const { step, barW } = barLayout(64, 640);
    expect(step).toBe(10);
    expect(barW).toBe(7.5);
    expect(barLayout(0, 100).step).toBe(100);
  });
});

describe('mirrorOrder', () => {
  it('puts the lowest band in the middle, highs on the edges, and uses every slot', () => {
    const o = mirrorOrder(8);
    expect(o).toHaveLength(8);
    expect(o[3]).toBe(0);
    expect(o[4]).toBe(0);
    expect(Math.max(...o)).toBeLessThan(8);
    expect(o[0]).toBeGreaterThan(o[2]!);
  });
});

/** A recording stand-in for CanvasRenderingContext2D: counts calls, accepts any property. */
function fakeCtx() {
  const calls: Record<string, number> = {};
  const target = {} as Record<string, unknown>;
  const gradient = { addColorStop: () => {} };
  const ctx = new Proxy(target, {
    get(t, k: string) {
      if (k in t) return t[k];
      return (..._args: unknown[]) => {
        calls[k] = (calls[k] ?? 0) + 1;
        return k.startsWith('create') ? gradient : undefined;
      };
    },
    set(t, k: string, v) {
      t[k] = v;
      return true;
    },
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
}

const frame = (over: Partial<Frame> = {}): Frame => ({
  width: 400,
  height: 200,
  bands: Float32Array.from({ length: 16 }, (_, i) => i / 16),
  peaks: new Float32Array(16).fill(0.5),
  wave: Uint8Array.from({ length: 256 }, (_, i) => 128 + Math.round(60 * Math.sin(i / 10))),
  bass: 0.5,
  pulse: 0.8,
  time: 1,
  stops: ['#000000', '#ffffff'],
  mirror: false,
  ...over,
});

describe('renderers', () => {
  it('bars: one shape per band plus peak caps', () => {
    const { ctx, calls } = fakeCtx();
    drawBars(ctx, frame());
    expect(calls.roundRect).toBe(16);
    expect(calls.fillRect).toBeGreaterThanOrEqual(16); // caps + pulse glow
  });

  it('wave: traces every sample, and a reflection in mirror mode', () => {
    const a = fakeCtx();
    drawWave(a.ctx, frame());
    const b = fakeCtx();
    drawWave(b.ctx, frame({ mirror: true }));
    expect(a.calls.lineTo).toBe(255 * 2 + 1);
    expect(b.calls.lineTo).toBe(255 * 3 + 1);
  });

  it('radial: two spokes per band', () => {
    const { ctx, calls } = fakeCtx();
    drawRadial(ctx, frame({ pulse: 0 }));
    expect(calls.lineTo).toBe(32);
    expect(calls.arc).toBe(1);
  });
});
