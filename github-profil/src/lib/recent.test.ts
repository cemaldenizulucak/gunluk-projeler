import { describe, expect, it } from 'vitest';
import { addRecent, clearRecent, loadRecent, removeRecent } from './recent';

describe('recent searches', () => {
  it('starts empty and survives bad storage', () => {
    expect(loadRecent()).toEqual([]);
    localStorage.setItem('gh-profile:recent', '{broken');
    expect(loadRecent()).toEqual([]);
  });

  it('puts the newest first without duplicates (case-insensitive)', () => {
    addRecent('one');
    addRecent('two');
    expect(addRecent('ONE')).toEqual(['ONE', 'two']);
    expect(loadRecent()).toEqual(['ONE', 'two']);
  });

  it('keeps at most six', () => {
    for (let i = 0; i < 9; i++) addRecent(`u${i}`);
    expect(loadRecent()).toEqual(['u8', 'u7', 'u6', 'u5', 'u4', 'u3']);
  });

  it('removes one or all', () => {
    addRecent('a');
    addRecent('b');
    expect(removeRecent('A')).toEqual(['b']);
    clearRecent();
    expect(loadRecent()).toEqual([]);
  });
});
