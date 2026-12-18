import { describe, expect, it } from 'vitest';
import { hexToOklch } from './color';
import { generatePalette, HARMONIES, mulberry32, shadeScale, type Slot } from './generate';

const five = (): Slot[] => ['#111111', '#333333', '#555555', '#777777', '#999999'].map((hex) => ({ hex, locked: false }));

describe('mulberry32', () => {
  it('is deterministic and in [0, 1)', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    for (let i = 0; i < 100; i++) {
      const x = a();
      expect(x).toBe(b());
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });
});

describe('generatePalette', () => {
  it.each(HARMONIES)('%s: returns valid hex for every slot', (h) => {
    const out = generatePalette(five(), h, mulberry32(7));
    expect(out).toHaveLength(5);
    for (const s of out) expect(s.hex).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('keeps locked colours exactly where they are', () => {
    const slots = five();
    slots[1] = { hex: '#e76f51', locked: true };
    slots[3] = { hex: '#264653', locked: true };
    const out = generatePalette(slots, 'auto', mulberry32(3));
    expect(out[1]).toEqual({ hex: '#e76f51', locked: true });
    expect(out[3]).toEqual({ hex: '#264653', locked: true });
    expect(out[0]!.hex).not.toBe('#111111');
  });

  it('is reproducible with the same seed', () => {
    expect(generatePalette(five(), 'triadic', mulberry32(9))).toEqual(generatePalette(five(), 'triadic', mulberry32(9)));
  });

  it('builds monochrome palettes around the locked colour hue', () => {
    const slots = five();
    slots[0] = { hex: '#2f5fd0', locked: true };
    const base = hexToOklch('#2f5fd0').h;
    const out = generatePalette(slots, 'monochrome', mulberry32(11));
    for (const s of out.slice(1)) {
      const { h, c } = hexToOklch(s.hex);
      if (c > 0.02) expect(Math.abs(((h - base + 540) % 360) - 180)).toBeLessThan(15);
    }
  });

  it('spreads lightness so the palette has light and dark members', () => {
    const ls = generatePalette(five(), 'analogous', mulberry32(5)).map((s) => hexToOklch(s.hex).l);
    expect(Math.max(...ls) - Math.min(...ls)).toBeGreaterThan(0.4);
  });
});

describe('shadeScale', () => {
  it('goes from light to dark', () => {
    const ls = shadeScale('#2a9d8f').map((h) => hexToOklch(h).l);
    expect(ls).toHaveLength(9);
    for (let i = 1; i < ls.length; i++) expect(ls[i]!).toBeLessThan(ls[i - 1]!);
  });
});
