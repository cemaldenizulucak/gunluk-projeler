import { describe, expect, it } from 'vitest';
import {
  contrastRatio, deltaE, formatRatio, hexToOklch, hexToOklchString, normalizeHex, oklchToHex, parseHex,
  readableText, relativeLuminance, wcagLevel,
} from './color';

describe('hex parsing', () => {
  it('accepts 3 and 6 digit hex with or without #', () => {
    expect(parseHex('#fff')).toEqual({ r: 255, g: 255, b: 255 });
    expect(parseHex('2A9D8F')).toEqual({ r: 42, g: 157, b: 143 });
    expect(normalizeHex(' #ABC ')).toBe('#aabbcc');
  });
  it('rejects invalid input', () => {
    for (const bad of ['', '#ff', '#ggg', '12345', '#1234567', 'red']) expect(parseHex(bad)).toBeNull();
  });
});

describe('OKLCH', () => {
  it('round-trips sRGB colours through OKLCH', () => {
    for (const hex of ['#000000', '#ffffff', '#264653', '#e76f51', '#7e4fd0', '#00ff00']) {
      expect(oklchToHex(hexToOklch(hex))).toBe(hex);
    }
  });
  it('has known reference values', () => {
    const white = hexToOklch('#ffffff');
    expect(white.l).toBeCloseTo(1, 3);
    expect(white.c).toBeLessThan(1e-3);
    const red = hexToOklch('#ff0000');
    expect(red.l).toBeCloseTo(0.628, 2);
    expect(red.c).toBeCloseTo(0.2577, 2);
    expect(red.h).toBeCloseTo(29.23, 0);
  });
  it('maps out-of-gamut colours into sRGB keeping lightness and hue', () => {
    const hex = oklchToHex({ l: 0.7, c: 0.4, h: 150 });
    expect(hex).toMatch(/^#[0-9a-f]{6}$/);
    const back = hexToOklch(hex);
    expect(back.l).toBeCloseTo(0.7, 1);
    expect(Math.abs(back.h - 150)).toBeLessThan(3);
    expect(back.c).toBeLessThan(0.4);
  });
  it('formats an oklch() string', () => {
    expect(hexToOklchString('#ffffff')).toMatch(/^oklch\(100\.0% 0\.000 /);
  });
  it('measures perceptual distance', () => {
    expect(deltaE('#123456', '#123456')).toBe(0);
    expect(deltaE('#000000', '#ffffff')).toBeCloseTo(1, 2);
  });
});

describe('WCAG contrast', () => {
  it('matches the spec reference values', () => {
    expect(relativeLuminance('#000000')).toBe(0);
    expect(relativeLuminance('#ffffff')).toBeCloseTo(1, 6);
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 6);
    expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21, 6);
    expect(contrastRatio('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
    expect(contrastRatio('#abcdef', '#abcdef')).toBe(1);
  });
  it('assigns levels on the unrounded ratio', () => {
    expect(wcagLevel(7)).toBe('AAA');
    expect(wcagLevel(4.5)).toBe('AA');
    expect(wcagLevel(4.499)).toBe('AA Large');
    expect(wcagLevel(3)).toBe('AA Large');
    expect(wcagLevel(2.99)).toBe('Fail');
  });
  it('never rounds a failing ratio up to a passing one', () => {
    expect(formatRatio(4.499)).toBe('4.49');
    expect(formatRatio(21)).toBe('21.00');
  });
  it('picks readable text colour', () => {
    expect(readableText('#ffffff')).toBe('#000000');
    expect(readableText('#15204a')).toBe('#ffffff');
    expect(readableText('#e9c46a')).toBe('#000000');
  });
});
