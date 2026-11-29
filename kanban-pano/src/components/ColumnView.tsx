import type { KeyboardEvent } from 'react';
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import type { Card, Column } from '../lib/board';
import { CardItem } from './CardItem';

interface Props {
  column: Column;
  cards: Card[];
  filtering: boolean;
  focusedId: string | null;
  onAdd: (columnId: string) => void;
  onOpen: (cardId: string) => void;
  onKey: (cardId: string, e: KeyboardEvent<HTMLElement>) => void;
}

export function ColumnView({ column, cards, filtering, focusedId, onAdd, onOpen, onKey }: Props) {
  const { setNodeRef, isOver } = useDroppable({ id: column.id });
  return (
    <section
      aria-label={column.title}
      className={`flex min-h-64 flex-col rounded-2xl border bg-slate-50/80 p-3 transition-colors dark:bg-slate-900/60 ${isOver ? 'border-brand-500 bg-brand-50/60 dark:bg-brand-500/10' : 'border-slate-200 dark:border-slate-800'}`}
    >
      <header className="mb-3 flex items-center justify-between px-1">
        <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
          {column.title}
          <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">{cards.length}</span>
        </h2>
        <button
          type="button"
          onClick={() => onAdd(column.id)}
          aria-label={`Add card to ${column.title}`}
          className="grid size-8 place-items-center rounded-lg text-lg text-slate-500 hover:bg-slate-200 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white"
        >
          +
        </button>
      </header>
      <SortableContext id={column.id} items={cards.map((c) => c.id)} strategy={verticalListSortingStrategy}>
        <div ref={setNodeRef} className="flex flex-1 flex-col gap-2">
          {cards.map((card) => (
            <CardItem key={card.id} card={card} focused={focusedId === card.id} onOpen={onOpen} onKey={onKey} />
          ))}
          {cards.length === 0 && (
            <p className="grid flex-1 place-items-center rounded-xl border-2 border-dashed border-slate-300 p-6 text-sm text-slate-400 dark:border-slate-700">
              {filtering ? 'No matching cards' : 'Drop cards here'}
            </p>
          )}
        </div>
      </SortableContext>
    </section>
  );
}
