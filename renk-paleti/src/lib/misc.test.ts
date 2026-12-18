import { describe, expect, it } from 'vitest';
import { simulate } from './cvd';
import { exportPalette } from './export';
import { colorName, uniqueSlugs } from './names';

describe('colour vision simulation', () => {
  it('leaves greys unchanged', () => {
    for (const v of ['protanopia', 'deuteranopia', 'tritanopia', 'achromatopsia'] as const) {
      expect(simulate('#808080', v)).toBe('#808080');
    }
  });
  it('makes red and green hard to tell apart for deuteranopes', () => {
    const r = simulate('#d03030', 'deuteranopia');
    const g = simulate('#3c9a4f', 'deuteranopia');
    expect(r).not.toBe('#d03030');
    // both collapse to yellowish-brown: red channel > blue channel for each
    for (const hex of [r, g]) expect(parseInt(hex.slice(1, 3), 16)).toBeGreaterThan(parseInt(hex.slice(5, 7), 16));
  });
  it('turns colours grey for achromatopsia', () => {
    const out = simulate('#e76f51', 'achromatopsia');
    expect(out.slice(1, 3)).toBe(out.slice(3, 5));
    expect(out.slice(3, 5)).toBe(out.slice(5, 7));
  });
  it('returns the input for normal vision', () => {
    expect(simulate('#ABCDEF', 'normal')).toBe('#abcdef');
  });
});

describe('names', () => {
  it('finds the nearest everyday name', () => {
    expect(colorName('#000000')).toBe('Black');
    expect(colorName('#ffffff')).toBe('White');
    expect(colorName('#e53935')).toBe('Red');
    expect(colorName('#14204b')).toBe('Navy');
  });
  it('de-duplicates slugs', () => {
    expect(uniqueSlugs(['#000000', '#010101', '#ffffff'])).toEqual(['black', 'black-2', 'white']);
  });
});

describe('export', () => {
  const pal = ['#264653', '#e9c46a'];
  it('writes CSS custom properties', () => {
    const css = exportPalette(pal, 'css');
    expect(css).toMatch(/^:root \{/);
    expect(css).toContain(': #264653;');
    expect(css.match(/--color-/g)).toHaveLength(2);
  });
  it('writes a Tailwind v4 @theme block in oklch', () => {
    const tw = exportPalette(pal, 'tailwind');
    expect(tw).toMatch(/^@theme \{/);
    expect(tw).toContain('oklch(');
    expect(tw).toContain('/* #e9c46a */');
  });
  it('writes valid JSON', () => {
    const data = JSON.parse(exportPalette(pal, 'json')) as { hex: string; rgb: string }[];
    expect(data.map((d) => d.hex)).toEqual(pal);
    expect(data[0]!.rgb).toBe('rgb(38 70 83)');
  });
  it('writes SCSS variables and a plain list', () => {
    expect(exportPalette(pal, 'scss')).toMatch(/^\$[a-z-]+: #264653;/);
    expect(exportPalette(pal, 'list')).toBe('#264653, #e9c46a\n');
  });
});
