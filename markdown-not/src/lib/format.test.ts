import { describe, expect, it } from 'vitest';
import { applyFormat, continueList, toggleTask } from './format';

describe('applyFormat', () => {
  it('wraps a selection and keeps it selected', () => {
    const r = applyFormat('say hello now', 4, 9, 'bold');
    expect(r.text).toBe('say **hello** now');
    expect(r.text.slice(r.selStart, r.selEnd)).toBe('hello');
  });
  it('toggles a wrap off again', () => {
    const r = applyFormat('say **hello** now', 6, 11, 'bold');
    expect(r.text).toBe('say hello now');
    expect(r.text.slice(r.selStart, r.selEnd)).toBe('hello');
  });
  it('inserts a placeholder when nothing is selected', () => {
    const r = applyFormat('', 0, 0, 'italic');
    expect(r.text).toBe('_italic text_');
    expect(r.text.slice(r.selStart, r.selEnd)).toBe('italic text');
  });
  it('builds a link and selects the url', () => {
    const r = applyFormat('see docs', 4, 8, 'link');
    expect(r.text).toBe('see [docs](https://)');
    expect(r.text.slice(r.selStart, r.selEnd)).toBe('https://');
  });
  it('toggles line prefixes on all selected lines', () => {
    const text = 'one\ntwo\nthree';
    const on = applyFormat(text, 1, 6, 'task');
    expect(on.text).toBe('- [ ] one\n- [ ] two\nthree');
    const off = applyFormat(on.text, 0, on.text.indexOf('three') - 1, 'task');
    expect(off.text).toBe(text);
  });
});

describe('continueList', () => {
  it('continues bullets, numbers and tasks', () => {
    expect(continueList('- a', 3)?.text).toBe('- a\n- ');
    expect(continueList('  9. a', 6)?.text).toBe('  9. a\n  10. ');
    expect(continueList('- [x] done', 10)?.text).toBe('- [x] done\n- [ ] ');
  });
  it('ends the list on an empty item and ignores normal lines', () => {
    expect(continueList('- a\n- ', 6)).toEqual({ text: '- a\n', selStart: 4, selEnd: 4 });
    expect(continueList('plain', 5)).toBeNull();
  });
});

describe('toggleTask', () => {
  it('flips the n-th checkbox and skips code blocks', () => {
    const text = '- [ ] a\n```\n- [ ] code\n```\n- [x] b';
    expect(toggleTask(text, 1)).toBe('- [ ] a\n```\n- [ ] code\n```\n- [ ] b');
    expect(toggleTask(text, 0)).toBe('- [x] a\n```\n- [ ] code\n```\n- [x] b');
  });
});
