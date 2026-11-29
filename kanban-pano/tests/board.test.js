import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBoard, addCard, updateCard, deleteCard, moveCard, shiftCard, filterCards, normalizeTags, isOverdue, stats, parseBoard, sampleBoard, allTags } from '../src/board.js';

const withCards = () => {
  let b = createBoard();
  b = addCard(b, 'todo', { title: 'A', tags: ['ui'] }, 'a');
  b = addCard(b, 'todo', { title: 'B', priority: 'high' }, 'b');
  b = addCard(b, 'doing', { title: 'C', description: 'needs review' }, 'c');
  return b;
};

test('addCard puts card at the end of the column and trims the title', () => {
  const b = addCard(createBoard(), 'todo', { title: '  Hello  ' }, 'x');
  assert.equal(b.cards.x.title, 'Hello');
  assert.deepEqual(b.columns[0].cardIds, ['x']);
});

test('addCard rejects empty title, bad priority and unknown column', () => {
  assert.throws(() => addCard(createBoard(), 'todo', { title: '   ' }), /title/);
  assert.throws(() => addCard(createBoard(), 'todo', { title: 'x', priority: 'urgent' }), /priority/);
  assert.throws(() => addCard(createBoard(), 'nope', { title: 'x' }), /column/);
});

test('updates are immutable', () => {
  const b1 = withCards();
  const b2 = updateCard(b1, 'a', { title: 'A2' });
  assert.equal(b1.cards.a.title, 'A');
  assert.equal(b2.cards.a.title, 'A2');
});

test('moveCard across columns at a given index', () => {
  const b = moveCard(withCards(), 'c', 'todo', 1);
  assert.deepEqual(b.columns[0].cardIds, ['a', 'c', 'b']);
  assert.deepEqual(b.columns[1].cardIds, []);
});

test('moveCard reorders inside the same column and clamps the index', () => {
  assert.deepEqual(moveCard(withCards(), 'a', 'todo', 99).columns[0].cardIds, ['b', 'a']);
  assert.deepEqual(moveCard(withCards(), 'b', 'todo', -5).columns[0].cardIds, ['b', 'a']);
});

test('shiftCard moves left/right and stops at the edges', () => {
  const b = withCards();
  assert.deepEqual(shiftCard(b, 'a', 1).columns[1].cardIds, ['a', 'c']);
  assert.equal(shiftCard(b, 'a', -1), b);
});

test('deleteCard removes the card everywhere', () => {
  const b = deleteCard(withCards(), 'a');
  assert.equal(b.cards.a, undefined);
  assert.deepEqual(b.columns[0].cardIds, ['b']);
});

test('filterCards by text, priority and tag', () => {
  const b = withCards();
  assert.deepEqual([...filterCards(b, { query: 'review' })], ['c']);
  assert.deepEqual([...filterCards(b, { priority: 'high' })], ['b']);
  assert.deepEqual([...filterCards(b, { tag: 'ui' })], ['a']);
  assert.equal(filterCards(b).size, 3);
});

test('normalizeTags dedupes, lowercases and accepts a comma string', () => {
  assert.deepEqual(normalizeTags('UI, bug, ui, '), ['ui', 'bug']);
});

test('isOverdue compares ISO dates', () => {
  assert.equal(isOverdue({ due: '2020-01-01' }, '2021-01-01'), true);
  assert.equal(isOverdue({ due: '' }, '2021-01-01'), false);
});

test('stats counts the last column as done', () => {
  assert.deepEqual(stats(sampleBoard()), { total: 4, done: 1, percent: 25 });
  assert.deepEqual(stats(createBoard()), { total: 0, done: 0, percent: 0 });
});

test('parseBoard round-trips and repairs broken data', () => {
  const b = withCards();
  assert.deepEqual(parseBoard(JSON.stringify(b)).columns, b.columns);
  const broken = { columns: [{ id: 'todo', cardIds: ['a', 'a', 'ghost'] }], cards: { a: { title: 'A', priority: 'weird' }, z: { title: 'orphan' }, bad: { title: '' } } };
  const fixed = parseBoard(broken);
  assert.deepEqual(fixed.columns[0].cardIds, ['a', 'z']);
  assert.equal(fixed.cards.a.priority, 'medium');
  assert.equal(fixed.cards.bad, undefined);
  assert.throws(() => parseBoard('{"hello":1}'), /valid/);
});

test('allTags lists unique sorted tags', () => {
  assert.deepEqual(allTags(sampleBoard()), ['a11y', 'core', 'docs', 'feature', 'ui']);
});
