// Pure board logic: no DOM, no storage. Every function returns a NEW board (immutable updates),
// which keeps the UI predictable and makes the logic easy to unit test.

export const DEFAULT_COLUMNS = [
  { id: 'todo', title: 'To Do' },
  { id: 'doing', title: 'In Progress' },
  { id: 'done', title: 'Done' }
];

export const PRIORITIES = ['low', 'medium', 'high'];

let counter = 0;
export function makeId(prefix = 'c') {
  counter += 1;
  return `${prefix}_${Date.now().toString(36)}_${counter.toString(36)}`;
}

export function createBoard(columns = DEFAULT_COLUMNS) {
  return { version: 1, columns: columns.map(c => ({ id: c.id, title: c.title, cardIds: [] })), cards: {} };
}

function requireColumn(board, columnId) {
  const col = board.columns.find(c => c.id === columnId);
  if (!col) throw new Error(`Unknown column: ${columnId}`);
  return col;
}

export function addCard(board, columnId, { title, description = '', priority = 'medium', tags = [], due = '' }, id = makeId()) {
  const clean = String(title ?? '').trim();
  if (!clean) throw new Error('Card title is required');
  if (!PRIORITIES.includes(priority)) throw new Error(`Invalid priority: ${priority}`);
  requireColumn(board, columnId);
  const card = { id, title: clean.slice(0, 120), description: String(description).slice(0, 2000), priority, tags: normalizeTags(tags), due, createdAt: new Date().toISOString() };
  return {
    ...board,
    cards: { ...board.cards, [id]: card },
    columns: board.columns.map(c => (c.id === columnId ? { ...c, cardIds: [...c.cardIds, id] } : c))
  };
}

export function updateCard(board, cardId, patch) {
  const card = board.cards[cardId];
  if (!card) throw new Error(`Unknown card: ${cardId}`);
  const next = { ...card, ...patch };
  if (patch.title !== undefined) {
    next.title = String(patch.title).trim().slice(0, 120);
    if (!next.title) throw new Error('Card title is required');
  }
  if (patch.tags !== undefined) next.tags = normalizeTags(patch.tags);
  if (!PRIORITIES.includes(next.priority)) throw new Error(`Invalid priority: ${next.priority}`);
  return { ...board, cards: { ...board.cards, [cardId]: next } };
}

export function deleteCard(board, cardId) {
  if (!board.cards[cardId]) return board;
  const { [cardId]: _removed, ...rest } = board.cards;
  return { ...board, cards: rest, columns: board.columns.map(c => ({ ...c, cardIds: c.cardIds.filter(id => id !== cardId) })) };
}

export function findCardColumn(board, cardId) {
  return board.columns.find(c => c.cardIds.includes(cardId)) || null;
}

// Moves a card to `toColumnId` at position `toIndex` (clamped). Works for reordering within a column too.
export function moveCard(board, cardId, toColumnId, toIndex = Infinity) {
  const from = findCardColumn(board, cardId);
  if (!from) throw new Error(`Unknown card: ${cardId}`);
  requireColumn(board, toColumnId);
  const columns = board.columns.map(c => ({ ...c, cardIds: c.cardIds.filter(id => id !== cardId) }));
  const target = columns.find(c => c.id === toColumnId);
  const index = Math.max(0, Math.min(Number.isFinite(toIndex) ? toIndex : target.cardIds.length, target.cardIds.length));
  target.cardIds.splice(index, 0, cardId);
  return { ...board, columns };
}

// Keyboard helper: move a card one column left (-1) or right (+1), keeping it at the top of the new column.
export function shiftCard(board, cardId, direction) {
  const from = findCardColumn(board, cardId);
  const i = board.columns.indexOf(from) + direction;
  if (!from || i < 0 || i >= board.columns.length) return board;
  return moveCard(board, cardId, board.columns[i].id, 0);
}

export function normalizeTags(tags) {
  const list = Array.isArray(tags) ? tags : String(tags).split(',');
  return [...new Set(list.map(t => String(t).trim().toLowerCase()).filter(Boolean))].slice(0, 6);
}

export function filterCards(board, { query = '', priority = '', tag = '' } = {}) {
  const q = query.trim().toLowerCase();
  const visible = new Set();
  for (const card of Object.values(board.cards)) {
    const text = `${card.title} ${card.description} ${card.tags.join(' ')}`.toLowerCase();
    if (q && !text.includes(q)) continue;
    if (priority && card.priority !== priority) continue;
    if (tag && !card.tags.includes(tag)) continue;
    visible.add(card.id);
  }
  return visible;
}

export function allTags(board) {
  return [...new Set(Object.values(board.cards).flatMap(c => c.tags))].sort();
}

export function isOverdue(card, today = new Date().toISOString().slice(0, 10)) {
  return Boolean(card.due) && card.due < today;
}

export function stats(board) {
  const total = Object.keys(board.cards).length;
  const doneCol = board.columns[board.columns.length - 1];
  const done = doneCol ? doneCol.cardIds.length : 0;
  return { total, done, percent: total ? Math.round((done / total) * 100) : 0 };
}

// Validates untrusted JSON (imported file or localStorage) and repairs what it can.
export function parseBoard(json) {
  const data = typeof json === 'string' ? JSON.parse(json) : json;
  if (!data || !Array.isArray(data.columns) || typeof data.cards !== 'object' || data.cards === null) throw new Error('Not a valid board file');
  const cards = {};
  for (const [id, c] of Object.entries(data.cards)) {
    if (!c || typeof c.title !== 'string' || !c.title.trim()) continue;
    cards[id] = { id, title: c.title.slice(0, 120), description: String(c.description ?? '').slice(0, 2000), priority: PRIORITIES.includes(c.priority) ? c.priority : 'medium', tags: normalizeTags(c.tags ?? []), due: /^\d{4}-\d{2}-\d{2}$/.test(c.due ?? '') ? c.due : '', createdAt: c.createdAt || new Date().toISOString() };
  }
  const seen = new Set();
  const columns = data.columns.filter(c => c && typeof c.id === 'string').map(c => ({
    id: c.id, title: String(c.title ?? c.id).slice(0, 40),
    cardIds: (Array.isArray(c.cardIds) ? c.cardIds : []).filter(id => cards[id] && !seen.has(id) && seen.add(id))
  }));
  if (!columns.length) throw new Error('Board has no columns');
  // Orphan cards (not in any column) go to the first column instead of disappearing.
  for (const id of Object.keys(cards)) if (!seen.has(id)) columns[0].cardIds.push(id);
  return { version: 1, columns, cards };
}

export function sampleBoard() {
  let b = createBoard();
  b = addCard(b, 'todo', { title: 'Write project README', description: 'Features, tech stack, how it works.', priority: 'high', tags: ['docs'] });
  b = addCard(b, 'todo', { title: 'Add dark mode', priority: 'low', tags: ['ui'] });
  b = addCard(b, 'doing', { title: 'Drag & drop between columns', description: 'Native HTML5 Drag and Drop API, plus keyboard support.', priority: 'high', tags: ['feature', 'a11y'] });
  b = addCard(b, 'done', { title: 'Board data model', description: 'Immutable updates, unit tested.', priority: 'medium', tags: ['core'] });
  return b;
}
