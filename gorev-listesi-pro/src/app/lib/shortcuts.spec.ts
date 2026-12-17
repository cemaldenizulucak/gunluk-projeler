import { Keymap } from './shortcuts';

describe('Keymap', () => {
  it('maps single keys, case-insensitive', () => {
    const k = new Keymap();
    expect(k.resolve({ key: 'J' })).toEqual({ type: 'next' });
    expect(k.resolve({ key: 'ArrowUp' })).toEqual({ type: 'prev' });
    expect(k.resolve({ key: ' ' })).toEqual({ type: 'toggle' });
    expect(k.resolve({ key: '2' })).toEqual({ type: 'priority', priority: 'medium' });
    expect(k.resolve({ key: '?' })).toEqual({ type: 'help' });
    expect(k.resolve({ key: 'q' })).toBeNull();
  });

  it('supports the "g then letter" chord', () => {
    const k = new Keymap();
    expect(k.resolve({ key: 'g' })).toBeNull();
    expect(k.resolve({ key: 'o' })).toEqual({ type: 'view', view: 'overdue' });
    // The chord is consumed: the next "t" is "due today" again.
    expect(k.resolve({ key: 't' })).toEqual({ type: 'dueToday' });
    k.resolve({ key: 'g' });
    expect(k.resolve({ key: 'q' })).toBeNull();
    expect(k.resolve({ key: 'j' })).toEqual({ type: 'next' });
  });

  it('stays out of the way while typing or with modifiers', () => {
    const k = new Keymap();
    expect(k.resolve({ key: 'j', typing: true })).toBeNull();
    expect(k.resolve({ key: 'j', ctrlKey: true })).toBeNull();
    expect(k.resolve({ key: 'z', metaKey: true })).toEqual({ type: 'undo' });
    expect(k.resolve({ key: 'x', altKey: true })).toBeNull();
  });
});
