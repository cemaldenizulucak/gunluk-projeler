import { describe, expect, it } from 'vitest';
import {
  createNote,
  deriveTitle,
  excerpt,
  extractTags,
  fileNameFor,
  noteStats,
  parseBackup,
  parseQuery,
  relativeTime,
  searchNotes,
  sortNotes,
  tagCounts,
  toBackup,
  toggleTagInQuery,
  UNTITLED,
} from './notes';

const note = (body: string, updatedAt: number, pinned = false) => ({ ...createNote(body, updatedAt, `id-${updatedAt}`), pinned });

describe('deriveTitle', () => {
  it('uses the first heading or line as plain text', () => {
    expect(deriveTitle('# Hello **world**\n\nbody')).toBe('Hello world');
    expect(deriveTitle('\n\n- [ ] buy [milk](http://x)\nmore')).toBe('buy milk');
    expect(deriveTitle('```\n# not a title\n```\nReal title')).toBe('Real title');
  });
  it('falls back for empty notes and trims long titles', () => {
    expect(deriveTitle('   \n')).toBe(UNTITLED);
    expect(deriveTitle('a'.repeat(200))).toHaveLength(80);
  });
});

describe('extractTags', () => {
  it('finds unique lowercase hashtags, also with non-latin letters', () => {
    expect(extractTags('Meeting #Work and #ideas, again #work. #çalışma')).toEqual(['çalışma', 'ideas', 'work']);
  });
  it('ignores headings, code, links, numbers and anchors', () => {
    const body = '# Heading\n## Sub\nissue #42 `#notatag` [a](https://x.dev/#anchor)\n```\n#code\n```\nreal #tag';
    expect(extractTags(body)).toEqual(['tag']);
  });
});

describe('excerpt and stats', () => {
  it('skips the title line and strips markdown', () => {
    expect(excerpt('# Title\n\nSome **bold** text\n- item\n- [x] done')).toBe('Some bold text item done');
  });
  it('counts words, reading time and tasks', () => {
    const s = noteStats('Hello world, it’s me\n- [x] done\n- [ ] open\n* [X] also');
    expect(s.words).toBe(7);
    expect(s.minutes).toBe(1);
    expect(s.tasksTotal).toBe(3);
    expect(s.tasksDone).toBe(2);
  });
});

describe('sorting and search', () => {
  const a = note('# Groceries\nmilk eggs #home', 100);
  const b = note('# Work plan\nship the milk feature #work', 200);
  const c = note('# Pinned idea\nsomething #home #idea', 50, true);

  it('puts pinned notes first, then newest', () => {
    expect(sortNotes([a, b, c]).map((n) => n.id)).toEqual([c.id, b.id, a.id]);
  });
  it('requires every term and ranks title matches higher', () => {
    expect(searchNotes([a, b, c], 'milk').map((n) => n.id)).toEqual([b.id, a.id]);
    expect(searchNotes([a, b, c], 'groceries milk').map((n) => n.id)).toEqual([a.id]);
    expect(searchNotes([a, b, c], 'nothing-here')).toEqual([]);
  });
  it('filters by #tag tokens', () => {
    expect(parseQuery('#Home  eggs')).toEqual({ terms: ['eggs'], tags: ['home'] });
    expect(searchNotes([a, b, c], '#home').map((n) => n.id)).toEqual([c.id, a.id]);
    expect(searchNotes([a, b, c], '#home eggs').map((n) => n.id)).toEqual([a.id]);
  });
  it('counts tags and toggles them in the query', () => {
    expect(tagCounts([a, b, c])[0]).toEqual(['home', 2]);
    expect(toggleTagInQuery('milk', 'home')).toBe('milk #home');
    expect(toggleTagInQuery('milk #Home', 'home')).toBe('milk');
  });
});

describe('helpers', () => {
  it('formats relative times', () => {
    const now = 10_000_000_000;
    expect(relativeTime(now - 10_000, now)).toBe('just now');
    expect(relativeTime(now - 5 * 60_000, now)).toBe('5 min ago');
    expect(relativeTime(now - 26 * 3_600_000, now)).toBe('yesterday');
  });
  it('makes safe file names', () => {
    expect(fileNameFor({ body: '# Çok Güzel / Notlar?' })).toBe('cok-guzel-notlar.md');
    expect(fileNameFor({ body: '' })).toBe('untitled-note.md');
    expect(fileNameFor({ body: '# !!!' })).toBe('note.md');
  });
});

describe('backup', () => {
  it('round-trips through JSON', () => {
    const notes = [note('# One #a', 10), note('Two', 20, true)];
    const parsed = parseBackup(JSON.parse(JSON.stringify(toBackup(notes))), 1000);
    expect(parsed.skipped).toBe(0);
    expect(parsed.notes.map((n) => [n.id, n.body, n.pinned, n.tags])).toEqual([
      [notes[1]!.id, 'Two', true, []],
      [notes[0]!.id, '# One #a', false, ['a']],
    ]);
  });
  it('drops invalid items, repairs ids and dates, and rejects other files', () => {
    const { notes, skipped } = parseBackup([{ body: 'ok', id: 'x', createdAt: 'nope' }, { body: 'dup', id: 'x' }, { title: 'no body' }, 42], 5000);
    expect(skipped).toBe(2);
    expect(notes).toHaveLength(2);
    expect(notes[0]!.createdAt).toBe(5000);
    expect(notes[1]!.id).not.toBe('x');
    expect(() => parseBackup({ hello: 'world' })).toThrow(/not a Margin backup/);
  });
});
