import { describe, expect, it } from 'vitest';
import type { Slot } from './generate';
import { createState, MAX_COLORS, paletteReducer as r } from './palette';
import { fromHash, load, save, STORAGE_KEY, toHash } from './storage';

const slots = (...hex: string[]): Slot[] => hex.map((h) => ({ hex: h, locked: false }));

describe('palette reducer', () => {
  it('undoes and redoes edits', () => {
    let s = createState(slots('#000000', '#ffffff'));
    s = r(s, { type: 'setHex', index: 0, hex: 'F00' });
    expect(s.slots[0]!.hex).toBe('#ff0000');
    s = r(s, { type: 'undo' });
    expect(s.slots[0]!.hex).toBe('#000000');
    s = r(s, { type: 'redo' });
    expect(s.slots[0]!.hex).toBe('#ff0000');
  });
  it('clears redo after a new edit and ignores no-op edits', () => {
    let s = createState(slots('#000000', '#ffffff'));
    s = r(s, { type: 'setHex', index: 0, hex: '#111111' });
    s = r(s, { type: 'undo' });
    s = r(s, { type: 'setHex', index: 1, hex: '#eeeeee' });
    expect(s.future).toHaveLength(0);
    const same = r(s, { type: 'setHex', index: 1, hex: '#EEEEEE' });
    expect(same).toBe(s);
  });
  it('rejects invalid hex', () => {
    const s = createState(slots('#000000', '#ffffff'));
    expect(r(s, { type: 'setHex', index: 0, hex: 'nope' })).toBe(s);
  });
  it('locks without adding an undo step', () => {
    let s = createState(slots('#000000', '#ffffff'));
    s = r(s, { type: 'toggleLock', index: 1 });
    expect(s.slots[1]!.locked).toBe(true);
    expect(s.past).toHaveLength(0);
  });
  it('enforces min and max size', () => {
    let s = createState(slots('#000000', '#ffffff'));
    expect(r(s, { type: 'remove', index: 0 })).toBe(s);
    for (let i = 0; i < 10; i++) s = r(s, { type: 'add', hex: '#123456' });
    expect(s.slots).toHaveLength(MAX_COLORS);
  });
  it('moves colours', () => {
    let s = createState(slots('#000000', '#ffffff', '#ff0000'));
    s = r(s, { type: 'move', index: 0, to: 2 });
    expect(s.slots.map((x) => x.hex)).toEqual(['#ffffff', '#ff0000', '#000000']);
    expect(r(s, { type: 'move', index: 0, to: -1 })).toBe(s);
  });
  it('caps history at 50 steps', () => {
    let s = createState(slots('#000000', '#ffffff'));
    for (let i = 0; i < 70; i++) s = r(s, { type: 'setHex', index: 0, hex: '#' + (i + 16).toString(16).padStart(6, '0') });
    expect(s.past).toHaveLength(50);
  });
});

describe('storage', () => {
  const mem = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
  };
  it('round-trips state', () => {
    const st = mem();
    const data = { slots: slots('#264653', '#e9c46a'), harmony: 'triadic' as const, saved: [{ id: 'a', name: 'Sea', colors: ['#264653', '#2a9d8f'], createdAt: '2026-12-18' }] };
    expect(save(data, st)).toBe(true);
    expect(load(st)).toEqual({ data, corrupt: false });
  });
  it('falls back to defaults on corrupt data and flags it', () => {
    const st = mem();
    st.setItem(STORAGE_KEY, '{oops');
    const res = load(st);
    expect(res.corrupt).toBe(true);
    expect(res.data.slots).toHaveLength(5);
    st.setItem(STORAGE_KEY, JSON.stringify({ slots: [{ hex: 'zzz' }, { hex: '#fff' }] }));
    expect(load(st).corrupt).toBe(true);
  });
  it('drops invalid saved palettes but keeps the good ones', () => {
    const st = mem();
    st.setItem(STORAGE_KEY, JSON.stringify({ slots: slots('#000', '#fff'), harmony: 'bogus', saved: [{ id: 'x', name: 'ok', colors: ['#000', '#fff'] }, { id: 'y', name: 'bad', colors: ['#000'] }, null] }));
    const { data } = load(st);
    expect(data.harmony).toBe('auto');
    expect(data.saved.map((s) => s.id)).toEqual(['x']);
  });
  it('reports a failed save instead of throwing', () => {
    expect(save({ slots: [], harmony: 'auto', saved: [] }, { setItem: () => { throw new Error('quota'); } })).toBe(false);
  });
  it('encodes and decodes the URL hash', () => {
    expect(toHash(['#264653', '#e9c46a'])).toBe('#264653-e9c46a');
    expect(fromHash('#264653-E9C46A')).toEqual(['#264653', '#e9c46a']);
    expect(fromHash('#/abc-def')).toEqual(['#aabbcc', '#ddeeff']);
    expect(fromHash('')).toBeNull();
    expect(fromHash('#264653')).toBeNull();
    expect(fromHash('#zzzzzz-000000')).toBeNull();
  });
});
