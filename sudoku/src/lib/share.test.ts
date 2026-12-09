import { describe, expect, it } from 'vitest';
import { PUZZLE } from '../test/fixtures';
import { fromHash, toHash } from './share';

describe('share links', () => {
  it('round-trips seeded puzzles', () => {
    const h = toHash({ kind: 'seed', difficulty: 'hard', seed: 482913 });
    expect(h).toBe('#hard-482913');
    expect(fromHash(h)).toEqual({ kind: 'seed', difficulty: 'hard', seed: 482913 });
  });
  it('round-trips hand-entered puzzles', () => {
    expect(fromHash(toHash({ kind: 'grid', grid: PUZZLE }))).toEqual({ kind: 'grid', grid: PUZZLE });
  });
  it('ignores junk', () => {
    expect(fromHash('')).toBeNull();
    expect(fromHash('#insane-1')).toBeNull();
    expect(fromHash('#p=123')).toBeNull();
    expect(fromHash('#hard-abc')).toBeNull();
  });
});
