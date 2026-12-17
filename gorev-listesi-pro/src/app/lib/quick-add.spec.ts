import { parseQuickAdd, resolveDueWord } from './quick-add';

const today = '2026-12-17'; // Thursday

describe('quick add parser', () => {
  it('pulls priority, due date and tags out of the title', () => {
    expect(parseQuickAdd('Send report !high @fri #Work #work', today)).toEqual({
      title: 'Send report',
      priority: 'high',
      due: '2026-12-18',
      tags: ['work'],
    });
  });

  it('accepts short forms', () => {
    expect(parseQuickAdd('a !2 @tom', today)).toMatchObject({ priority: 'medium', due: '2026-12-18' });
    expect(parseQuickAdd('a !l @+3', today)).toMatchObject({ priority: 'low', due: '2026-12-20' });
    expect(parseQuickAdd('a @+2w', today).due).toBe('2026-12-31');
  });

  it('keeps unknown tokens in the title so nothing typed is lost', () => {
    expect(parseQuickAdd('Email bob@example.com !wow @someday', today)).toEqual({
      title: 'Email bob@example.com !wow @someday',
      priority: 'none',
      due: null,
      tags: [],
    });
  });

  it('returns an empty title when only tokens were typed', () => {
    expect(parseQuickAdd('  !high #x ', today).title).toBe('');
  });

  it('resolves weekdays to the next occurrence, never today', () => {
    expect(resolveDueWord('thu', today)).toBe('2026-12-24');
    expect(resolveDueWord('monday', today)).toBe('2026-12-21');
    expect(resolveDueWord('2027-01-15', today)).toBe('2027-01-15');
    expect(resolveDueWord('2027-02-31', today)).toBeNull();
    expect(resolveDueWord('today', today)).toBe(today);
  });
});
