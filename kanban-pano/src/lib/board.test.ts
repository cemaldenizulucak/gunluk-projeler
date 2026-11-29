import { describe, expect, it } from 'vitest';
import {
  addCard, allTags, createBoard, deleteCard, dropIndex, filterCards, isOverdue, moveCard, normalizeTags,
  nudgeCard, parseBoard, sampleBoard, shiftCard, stats, updateCard, EMPTY_FILTERS, type Card,
} from './board';

const withCards = () => {
  let b = createBoard();
  b = addCard(b, 'todo', { title: 'A', tags: ['ui'] }, 'a');
  b = addCard(b, 'todo', { title: 'B', priority: 'high' }, 'b');
  b = addCard(b, 'doing', { title: 'C', description: 'needs review' }, 'c');
  return b;
};
const ids = (b: ReturnType<typeof createBoard>, i: number) => b.columns[i]!.cardIds;

describe('adding and editing cards', () => {
  it('adds a card to the end of the column and trims the title', () => {
    const b = addCard(createBoard(), 'todo', { title: '  Hello  ' }, 'x');
    expect(b.cards.x!.title).toBe('Hello');
    expect(ids(b, 0)).toEqual(['x']);
  });

  it('rejects an empty title, a bad priority and an unknown column', () => {
    expect(() => addCard(createBoard(), 'todo', { title: '   ' })).toThrow(/title/);
    // @ts-expect-error invalid priority on purpose
    expect(() => addCard(createBoard(), 'todo', { title: 'x', priority: 'urgent' })).toThrow(/priority/);
    expect(() => addCard(createBoard(), 'nope', { title: 'x' })).toThrow(/column/);
  });

  it('never mutates the previous board', () => {
    const b1 = withCards();
    const b2 = updateCard(b1, 'a', { title: 'A2', tags: 'New, new' });
    expect(b1.cards.a!.title).toBe('A');
    expect(b2.cards.a).toMatchObject({ title: 'A2', tags: ['new'] });
  });

  it('removes a deleted card everywhere', () => {
    const b = deleteCard(withCards(), 'a');
    expect(b.cards.a).toBeUndefined();
    expect(ids(b, 0)).toEqual(['b']);
  });
});

describe('moving cards', () => {
  it('moves across columns at a given index', () => {
    const b = moveCard(withCards(), 'c', 'todo', 1);
    expect(ids(b, 0)).toEqual(['a', 'c', 'b']);
    expect(ids(b, 1)).toEqual([]);
  });

  it('reorders inside one column and clamps the index', () => {
    expect(ids(moveCard(withCards(), 'a', 'todo', 99), 0)).toEqual(['b', 'a']);
    expect(ids(moveCard(withCards(), 'b', 'todo', -5), 0)).toEqual(['b', 'a']);
  });

  it('shifts left/right with the keyboard and stops at the edges', () => {
    const b = withCards();
    expect(ids(shiftCard(b, 'a', 1), 1)).toEqual(['a', 'c']);
    expect(shiftCard(b, 'a', -1)).toBe(b);
  });

  it('nudges up/down inside a column and stops at the edges', () => {
    const b = withCards();
    expect(ids(nudgeCard(b, 'a', 1), 0)).toEqual(['b', 'a']);
    expect(nudgeCard(b, 'a', -1)).toBe(b);
  });

  it('computes the drop index on the full column so hidden cards keep their order', () => {
    const col = { id: 'todo', title: 'To Do', cardIds: ['a', 'hidden', 'b'] };
    expect(dropIndex(col, 'b')).toBe(2);
    expect(dropIndex(col, 'todo')).toBe(3); // dropped on the column itself → end
    expect(dropIndex(col, null)).toBe(3);
  });
});

describe('filters and stats', () => {
  it('filters by text, priority and tag', () => {
    const b = withCards();
    expect([...filterCards(b, { ...EMPTY_FILTERS, query: 'review' })]).toEqual(['c']);
    expect([...filterCards(b, { ...EMPTY_FILTERS, priority: 'high' })]).toEqual(['b']);
    expect([...filterCards(b, { ...EMPTY_FILTERS, tag: 'ui' })]).toEqual(['a']);
    expect(filterCards(b).size).toBe(3);
  });

  it('normalizes tags: dedupe, lowercase, comma string', () => {
    expect(normalizeTags('UI, bug, ui, ')).toEqual(['ui', 'bug']);
  });

  it('detects overdue cards by ISO date', () => {
    expect(isOverdue({ due: '2020-01-01' } as Card, '2021-01-01')).toBe(true);
    expect(isOverdue({ due: '' } as Card, '2021-01-01')).toBe(false);
  });

  it('counts the last column as done', () => {
    expect(stats(sampleBoard())).toEqual({ total: 4, done: 1, percent: 25 });
    expect(stats(createBoard())).toEqual({ total: 0, done: 0, percent: 0 });
  });

  it('lists unique, sorted tags', () => {
    expect(allTags(sampleBoard())).toEqual(['a11y', 'core', 'docs', 'feature', 'ui']);
  });
});

describe('parseBoard (untrusted input)', () => {
  it('round-trips a valid board', () => {
    const b = withCards();
    expect(parseBoard(JSON.stringify(b)).columns).toEqual(b.columns);
  });

  it('repairs broken data and rejects non-boards', () => {
    const broken = {
      columns: [{ id: 'todo', cardIds: ['a', 'a', 'ghost'] }],
      cards: { a: { title: 'A', priority: 'weird' }, z: { title: 'orphan' }, bad: { title: '' } },
    };
    const fixed = parseBoard(broken);
    expect(ids(fixed, 0)).toEqual(['a', 'z']);
    expect(fixed.cards.a!.priority).toBe('medium');
    expect(fixed.cards.bad).toBeUndefined();
    expect(() => parseBoard('{"hello":1}')).toThrow(/valid/);
    expect(() => parseBoard({ columns: [], cards: {} })).toThrow(/columns/);
  });
});
