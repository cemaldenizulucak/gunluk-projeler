import { describe, expect, it } from 'vitest';
import { makeInput, parseCustom, rng } from './input';
import { DEFAULTS, fromHash, toHash } from './settings';

describe('rng / makeInput', () => {
  it('is deterministic for a seed', () => {
    expect(makeInput('random', 30, 7)).toEqual(makeInput('random', 30, 7));
    expect(makeInput('random', 30, 7)).not.toEqual(makeInput('random', 30, 8));
    const r = rng(1);
    for (let i = 0; i < 100; i++) {
      const v = r();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('builds the requested shapes', () => {
    const rev = makeInput('reversed', 20, 1);
    expect(rev).toEqual([...rev].sort((a, b) => b - a));
    expect(new Set(makeInput('few', 50, 1)).size).toBeLessThanOrEqual(4);
    const nearly = makeInput('nearly', 50, 1);
    const outOfOrder = nearly.filter((v, i) => i > 0 && v < nearly[i - 1]!).length;
    expect(outOfOrder).toBeGreaterThan(0);
    expect(outOfOrder).toBeLessThanOrEqual(5);
  });

  it('clamps the size', () => {
    expect(makeInput('random', 1, 1)).toHaveLength(5);
    expect(makeInput('random', 5000, 1)).toHaveLength(100);
  });
});

describe('parseCustom', () => {
  it('accepts commas, spaces and semicolons', () => {
    expect(parseCustom(' 5, 3 8;1 ')).toEqual({ ok: true, values: [5, 3, 8, 1] });
  });
  it.each([
    ['', /Type some numbers/],
    ['4', /at least 2/],
    ['3, x, 4', /"x" is not a whole number/],
    ['3, -2', /"-2" is not a whole number/],
    ['2.5 3', /"2.5"/],
    ['0 4', /out of range/],
    ['1000 4', /out of range/],
    [Array(101).fill(3).join(','), /Up to 100 numbers/],
  ])('rejects %j', (text, msg) => {
    const r = parseCustom(text);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(msg);
  });
});

describe('settings hash', () => {
  it('round-trips', () => {
    const s = { ...DEFAULTS, mode: 'race' as const, algo: 'heap' as const, race: ['merge', 'quick'] as const, pattern: 'nearly' as const, size: 64, seed: 123, speed: 250 };
    expect(fromHash(toHash({ ...s, race: [...s.race] }))).toEqual({ ...s, race: [...s.race] });
    const custom = { ...DEFAULTS, custom: [9, 4, 7] };
    expect(fromHash(toHash(custom)).custom).toEqual([9, 4, 7]);
  });

  it('ignores garbage instead of crashing', () => {
    const s = fromHash('#mode=fast&algo=bogo&race=quick&data=zigzag&n=-4&seed=abc&speed=99999&values=1,x');
    expect(s.mode).toBe('single');
    expect(s.algo).toBe(DEFAULTS.algo);
    expect(s.race).toEqual(DEFAULTS.race);
    expect(s.pattern).toBe('random');
    expect(s.size).toBe(DEFAULTS.size);
    expect(s.speed).toBe(1000);
    expect(s.custom).toBeNull();
  });

  it('clamps size into range', () => {
    expect(fromHash('#n=2').size).toBe(5);
    expect(fromHash('#n=900').size).toBe(100);
  });
});
