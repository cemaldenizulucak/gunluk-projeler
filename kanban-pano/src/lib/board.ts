// Pure board logic: no React, no DOM, no storage. Every function returns a NEW board
// (immutable updates), which keeps state predictable and makes the logic easy to unit test.

export const PRIORITIES = ['low', 'medium', 'high'] as const;
export type Priority = (typeof PRIORITIES)[number];

export interface Card {
  id: string;
  title: string;
  description: string;
  priority: Priority;
  tags: string[];
  due: string; // YYYY-MM-DD or ''
  createdAt: string;
}

export interface Column {
  id: string;
  title: string;
  cardIds: string[];
}

export interface Board {
  version: 1;
  columns: Column[];
  cards: Record<string, Card>;
}

export interface CardInput {
  title: string;
  description?: string;
  priority?: Priority;
  tags?: string[] | string;
  due?: string;
}

export interface Filters {
  query: string;
  priority: Priority | '';
  tag: string;
}

export const EMPTY_FILTERS: Filters = { query: '', priority: '', tag: '' };

export const DEFAULT_COLUMNS = [
  { id: 'todo', title: 'To Do' },
  { id: 'doing', title: 'In Progress' },
  { id: 'done', title: 'Done' },
] as const;

const isPriority = (p: unknown): p is Priority => PRIORITIES.includes(p as Priority);

export const makeId = (): string => `c_${crypto.randomUUID().slice(0, 8)}`;

export function createBoard(columns: readonly { id: string; title: string }[] = DEFAULT_COLUMNS): Board {
  return { version: 1, columns: columns.map((c) => ({ id: c.id, title: c.title, cardIds: [] })), cards: {} };
}

function requireColumn(board: Board, columnId: string): Column {
  const col = board.columns.find((c) => c.id === columnId);
  if (!col) throw new Error(`Unknown column: ${columnId}`);
  return col;
}

export function normalizeTags(tags: unknown): string[] {
  const list = Array.isArray(tags) ? tags : String(tags ?? '').split(',');
  return [...new Set(list.map((t) => String(t).trim().toLowerCase()).filter(Boolean))].slice(0, 6);
}

export function addCard(board: Board, columnId: string, input: CardInput, id: string = makeId()): Board {
  const title = String(input.title ?? '').trim();
  if (!title) throw new Error('Card title is required');
  const priority = input.priority ?? 'medium';
  if (!isPriority(priority)) throw new Error(`Invalid priority: ${String(priority)}`);
  requireColumn(board, columnId);
  const card: Card = {
    id,
    title: title.slice(0, 120),
    description: String(input.description ?? '').slice(0, 2000),
    priority,
    tags: normalizeTags(input.tags ?? []),
    due: input.due ?? '',
    createdAt: new Date().toISOString(),
  };
  return {
    ...board,
    cards: { ...board.cards, [id]: card },
    columns: board.columns.map((c) => (c.id === columnId ? { ...c, cardIds: [...c.cardIds, id] } : c)),
  };
}

export function updateCard(board: Board, cardId: string, patch: Partial<CardInput>): Board {
  const card = board.cards[cardId];
  if (!card) throw new Error(`Unknown card: ${cardId}`);
  const next: Card = { ...card };
  if (patch.title !== undefined) {
    next.title = String(patch.title).trim().slice(0, 120);
    if (!next.title) throw new Error('Card title is required');
  }
  if (patch.description !== undefined) next.description = String(patch.description).slice(0, 2000);
  if (patch.priority !== undefined) {
    if (!isPriority(patch.priority)) throw new Error(`Invalid priority: ${String(patch.priority)}`);
    next.priority = patch.priority;
  }
  if (patch.tags !== undefined) next.tags = normalizeTags(patch.tags);
  if (patch.due !== undefined) next.due = patch.due;
  return { ...board, cards: { ...board.cards, [cardId]: next } };
}

export function deleteCard(board: Board, cardId: string): Board {
  if (!board.cards[cardId]) return board;
  const { [cardId]: _removed, ...rest } = board.cards;
  return { ...board, cards: rest, columns: board.columns.map((c) => ({ ...c, cardIds: c.cardIds.filter((id) => id !== cardId) })) };
}

export function findCardColumn(board: Board, cardId: string): Column | undefined {
  return board.columns.find((c) => c.cardIds.includes(cardId));
}

/** Moves a card to `toColumnId` at `toIndex` (clamped). Also handles reordering inside one column. */
export function moveCard(board: Board, cardId: string, toColumnId: string, toIndex = Infinity): Board {
  if (!findCardColumn(board, cardId)) throw new Error(`Unknown card: ${cardId}`);
  requireColumn(board, toColumnId);
  const columns = board.columns.map((c) => ({ ...c, cardIds: c.cardIds.filter((id) => id !== cardId) }));
  const target = columns.find((c) => c.id === toColumnId)!;
  const index = Math.max(0, Math.min(Number.isFinite(toIndex) ? toIndex : target.cardIds.length, target.cardIds.length));
  target.cardIds.splice(index, 0, cardId);
  return { ...board, columns };
}

/** Keyboard helper: move a card one column left (-1) or right (+1), to the top of the new column. */
export function shiftCard(board: Board, cardId: string, direction: -1 | 1): Board {
  const from = findCardColumn(board, cardId);
  if (!from) return board;
  const target = board.columns[board.columns.indexOf(from) + direction];
  return target ? moveCard(board, cardId, target.id, 0) : board;
}

export function filterCards(board: Board, { query, priority, tag }: Filters = EMPTY_FILTERS): Set<string> {
  const q = query.trim().toLowerCase();
  const visible = new Set<string>();
  for (const card of Object.values(board.cards)) {
    const text = `${card.title} ${card.description} ${card.tags.join(' ')}`.toLowerCase();
    if (q && !text.includes(q)) continue;
    if (priority && card.priority !== priority) continue;
    if (tag && !card.tags.includes(tag)) continue;
    visible.add(card.id);
  }
  return visible;
}

export const isFiltering = (f: Filters): boolean => Boolean(f.query.trim() || f.priority || f.tag);

export function allTags(board: Board): string[] {
  return [...new Set(Object.values(board.cards).flatMap((c) => c.tags))].sort();
}

export function isOverdue(card: Card, today = new Date().toISOString().slice(0, 10)): boolean {
  return Boolean(card.due) && card.due < today;
}

export function stats(board: Board): { total: number; done: number; percent: number } {
  const total = Object.keys(board.cards).length;
  const done = board.columns.at(-1)?.cardIds.length ?? 0;
  return { total, done, percent: total ? Math.round((done / total) * 100) : 0 };
}

/** Validates untrusted JSON (an imported file or localStorage) and repairs what it can. */
export function parseBoard(json: unknown): Board {
  const data = (typeof json === 'string' ? JSON.parse(json) : json) as Record<string, unknown> | null;
  if (!data || !Array.isArray(data.columns) || typeof data.cards !== 'object' || data.cards === null) {
    throw new Error('Not a valid board file');
  }
  const cards: Record<string, Card> = {};
  for (const [id, raw] of Object.entries(data.cards as Record<string, unknown>)) {
    const c = raw as Partial<Card> | null;
    if (!c || typeof c.title !== 'string' || !c.title.trim()) continue;
    cards[id] = {
      id,
      title: c.title.slice(0, 120),
      description: String(c.description ?? '').slice(0, 2000),
      priority: isPriority(c.priority) ? c.priority : 'medium',
      tags: normalizeTags(c.tags ?? []),
      due: /^\d{4}-\d{2}-\d{2}$/.test(c.due ?? '') ? (c.due as string) : '',
      createdAt: typeof c.createdAt === 'string' ? c.createdAt : new Date().toISOString(),
    };
  }
  const seen = new Set<string>();
  const columns: Column[] = (data.columns as unknown[])
    .filter((c): c is Partial<Column> & { id: string } => !!c && typeof (c as Column).id === 'string')
    .map((c) => ({
      id: c.id,
      title: String(c.title ?? c.id).slice(0, 40),
      cardIds: (Array.isArray(c.cardIds) ? c.cardIds : []).filter((id) => cards[id] && !seen.has(id) && !!seen.add(id)),
    }));
  const first = columns[0];
  if (!first) throw new Error('Board has no columns');
  // Orphan cards (not in any column) go to the first column instead of disappearing.
  for (const id of Object.keys(cards)) if (!seen.has(id)) first.cardIds.push(id);
  return { version: 1, columns, cards };
}

export function sampleBoard(): Board {
  let b = createBoard();
  b = addCard(b, 'todo', { title: 'Write project README', description: 'Features, tech stack, how it works.', priority: 'high', tags: ['docs'] });
  b = addCard(b, 'todo', { title: 'Polish mobile layout', priority: 'low', tags: ['ui'] });
  b = addCard(b, 'doing', { title: 'Accessible drag & drop', description: 'Pointer and touch with dnd-kit, plus arrow-key moves.', priority: 'high', tags: ['feature', 'a11y'] });
  b = addCard(b, 'done', { title: 'Typed board model', description: 'Immutable updates, unit tested with Vitest.', priority: 'medium', tags: ['core'] });
  return b;
}

/**
 * Where a dragged card lands when dropped on `overId` (a card or the column itself).
 * Using the over card's index in the FULL column (not the filtered view) means hidden
 * cards keep their order while filters are active. For a move inside the same column this
 * matches "array move" semantics; for a move from another column the card lands before `overId`.
 */
export function dropIndex(column: Column, overId: string | null | undefined): number {
  const i = overId ? column.cardIds.indexOf(overId) : -1;
  return i === -1 ? column.cardIds.length : i;
}

/** Keyboard helper: move a card one slot up (-1) or down (+1) inside its column. */
export function nudgeCard(board: Board, cardId: string, direction: -1 | 1): Board {
  const col = findCardColumn(board, cardId);
  if (!col) return board;
  const i = col.cardIds.indexOf(cardId) + direction;
  return i < 0 || i >= col.cardIds.length ? board : moveCard(board, cardId, col.id, i);
}
