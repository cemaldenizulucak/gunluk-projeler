import { useEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  TouchSensor,
  closestCorners,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  EMPTY_FILTERS,
  addCard,
  allTags,
  deleteCard,
  dropIndex,
  filterCards,
  findCardColumn,
  isFiltering,
  moveCard,
  nudgeCard,
  parseBoard,
  sampleBoard,
  shiftCard,
  stats,
  updateCard,
  type Board,
  type CardInput,
  type Filters,
} from './lib/board';
import { useBoard } from './hooks/useBoard';
import { useTheme } from './hooks/useTheme';
import { useToast } from './hooks/useToast';
import { ColumnView } from './components/ColumnView';
import { CardView } from './components/CardItem';
import { CardDialog } from './components/CardDialog';
import { Toolbar } from './components/Toolbar';
import { Toast } from './components/Toast';

type Editing = { mode: 'new'; columnId: string } | { mode: 'edit'; cardId: string } | null;

const ghostBtn =
  'rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-200 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white';

/** The column a drag target belongs to: either a column id or a card id. */
const targetColumn = (board: Board, overId: string) => board.columns.find((c) => c.id === overId) ?? findCardColumn(board, overId);

export default function App() {
  const { board, update, undo } = useBoard();
  const { dark, toggle } = useTheme();
  const { toast, show, dismiss } = useToast();
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [editing, setEditing] = useState<Editing>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const visible = useMemo(() => filterCards(board, filters), [board, filters]);
  const tags = useMemo(() => allTags(board), [board]);
  const progress = stats(board);
  const filtering = isFiltering(filters);

  // A small distance threshold keeps a simple click as "open card", not "start drag".
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }),
  );

  // "/" focuses search from anywhere (except while typing).
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      const tag = (document.activeElement?.tagName ?? '').toUpperCase();
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  function removeCard(id: string) {
    const title = board.cards[id]?.title;
    update((b) => deleteCard(b, id), true);
    show(`Deleted “${title}”`, { label: 'Undo', run: undo });
  }

  function onCardKey(id: string, e: KeyboardEvent<HTMLElement>) {
    const moves: Record<string, (b: Board) => Board> = {
      ArrowRight: (b) => shiftCard(b, id, 1),
      ArrowLeft: (b) => shiftCard(b, id, -1),
      ArrowDown: (b) => nudgeCard(b, id, 1),
      ArrowUp: (b) => nudgeCard(b, id, -1),
    };
    const move = moves[e.key];
    if (move) {
      e.preventDefault();
      const next = move(board);
      update(() => next);
      setFocusedId(null);
      queueMicrotask(() => setFocusedId(id)); // keep focus on the moved card after re-render
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') show(`Moved to ${findCardColumn(next, id)?.title}`);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      setEditing({ mode: 'edit', cardId: id });
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      removeCard(id);
    }
  }

  // ---------- Drag & drop ----------
  const onDragStart = (e: DragStartEvent) => setActiveId(String(e.active.id));

  // Moving into another column happens live while dragging, so the target column makes room.
  function onDragOver({ active, over }: DragOverEvent) {
    if (!over) return;
    const id = String(active.id);
    const from = findCardColumn(board, id);
    const to = targetColumn(board, String(over.id));
    if (!from || !to || from.id === to.id) return;
    update((b) => moveCard(b, id, to.id, dropIndex(to, String(over.id))));
  }

  // Reordering inside one column is applied on drop.
  function onDragEnd({ active, over }: DragEndEvent) {
    setActiveId(null);
    if (!over) return;
    const id = String(active.id);
    const to = targetColumn(board, String(over.id));
    if (!to || active.id === over.id) return;
    update((b) => moveCard(b, id, to.id, dropIndex(to, String(over.id))));
  }

  // ---------- Dialog ----------
  const editingCard = editing?.mode === 'edit' ? (board.cards[editing.cardId] ?? null) : null;
  function saveCard(input: CardInput) {
    if (!editing) return;
    const next = editing.mode === 'new' ? addCard(board, editing.columnId, input) : updateCard(board, editing.cardId, input);
    update(() => next); // throws before this line on invalid input, so the dialog can show the error
    setEditing(null);
  }

  // ---------- Import / export / reset ----------
  function exportBoard() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(board, null, 2)], { type: 'application/json' }));
    Object.assign(document.createElement('a'), { href: url, download: `kanban-${new Date().toISOString().slice(0, 10)}.json` }).click();
    URL.revokeObjectURL(url);
  }
  async function importBoard(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const next = parseBoard(await file.text());
      update(() => next, true);
      show('Board imported', { label: 'Undo', run: undo });
    } catch (err) {
      show(`Import failed: ${err instanceof Error ? err.message : 'unknown error'}`);
    }
  }
  function resetBoard() {
    update(() => sampleBoard(), true);
    show('Board reset to sample', { label: 'Undo', run: undo });
  }

  const activeCard = activeId ? board.cards[activeId] : undefined;

  return (
    <div className="mx-auto flex min-h-dvh max-w-7xl flex-col gap-4 px-4 py-5 sm:px-6">
      <header className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="flex items-center gap-3">
          <span aria-hidden className="grid size-9 place-items-center rounded-xl bg-brand-600 text-lg font-black text-white shadow">
            ▦
          </span>
          <h1 className="text-xl font-extrabold tracking-tight">Kanban Board</h1>
        </div>
        <div className="flex min-w-48 flex-1 items-center gap-3" aria-live="polite">
          <div
            className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
            role="progressbar"
            aria-label="Completed"
            aria-valuenow={progress.percent}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className="h-full rounded-full bg-emerald-500 transition-[width] duration-500" style={{ width: `${progress.percent}%` }} />
          </div>
          <span className="text-xs font-medium whitespace-nowrap text-slate-500 dark:text-slate-400">
            {progress.done}/{progress.total} done · {progress.percent}%
          </span>
        </div>
        <nav className="flex items-center gap-1" aria-label="Board actions">
          <button type="button" onClick={toggle} aria-label="Toggle dark mode" className={ghostBtn}>
            {dark ? '☀️' : '🌙'}
          </button>
          <button type="button" onClick={exportBoard} className={ghostBtn}>
            Export
          </button>
          <label className={`${ghostBtn} cursor-pointer`}>
            Import
            <input type="file" accept="application/json" onChange={importBoard} className="sr-only" />
          </label>
          <button type="button" onClick={resetBoard} className={`${ghostBtn} text-rose-600! dark:text-rose-400!`}>
            Reset
          </button>
        </nav>
      </header>

      <Toolbar ref={searchRef} filters={filters} tags={tags} onChange={setFilters} />

      <DndContext sensors={sensors} collisionDetection={closestCorners} onDragStart={onDragStart} onDragOver={onDragOver} onDragEnd={onDragEnd} onDragCancel={() => setActiveId(null)}>
        <main aria-label="Board" className="grid flex-1 grid-cols-1 items-start gap-4 md:grid-cols-3">
          {board.columns.map((col) => (
            <ColumnView
              key={col.id}
              column={col}
              cards={col.cardIds.filter((id) => visible.has(id)).map((id) => board.cards[id]!)}
              filtering={filtering}
              focusedId={focusedId}
              onAdd={(columnId) => setEditing({ mode: 'new', columnId })}
              onOpen={(cardId) => setEditing({ mode: 'edit', cardId })}
              onKey={onCardKey}
            />
          ))}
        </main>
        <DragOverlay>{activeCard ? <CardView card={activeCard} overlay /> : null}</DragOverlay>
      </DndContext>

      <CardDialog
        open={editing !== null}
        card={editingCard}
        onSave={saveCard}
        onClose={() => setEditing(null)}
        onDelete={() => {
          if (editing?.mode === 'edit') removeCard(editing.cardId);
          setEditing(null);
        }}
      />
      <Toast toast={toast} onDismiss={dismiss} />

      <footer className="pt-2 text-center text-xs text-slate-400">
        React · TypeScript · Tailwind CSS · dnd-kit ·{' '}
        <a className="underline hover:text-slate-600" href="https://github.com/cemaldenizulucak/gunluk-projeler/tree/main/kanban-pano">
          Source
        </a>
      </footer>
    </div>
  );
}
