import { useEffect, useRef, type KeyboardEvent } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { isOverdue, type Card } from '../lib/board';

const PRIORITY_STYLES: Record<Card['priority'], string> = {
  high: 'bg-rose-500',
  medium: 'bg-amber-400',
  low: 'bg-emerald-500',
};

interface Props {
  card: Card;
  focused?: boolean;
  overlay?: boolean;
  onOpen?: (id: string) => void;
  onKey?: (id: string, e: KeyboardEvent<HTMLElement>) => void;
}

export function CardView({ card, overlay }: { card: Card; overlay?: boolean }) {
  const overdue = isOverdue(card);
  return (
    <div
      className={`relative rounded-xl border border-slate-200 bg-white py-3 pr-3 pl-4 text-left shadow-sm dark:border-slate-700 dark:bg-slate-800 ${overlay ? 'rotate-2 shadow-xl ring-2 ring-brand-500' : ''}`}
    >
      <span aria-hidden className={`absolute inset-y-2 left-1 w-1 rounded-full ${PRIORITY_STYLES[card.priority]}`} />
      <h3 className="text-sm font-semibold leading-snug break-words">{card.title}</h3>
      {card.description && <p className="mt-1 line-clamp-3 text-xs text-slate-500 dark:text-slate-400">{card.description}</p>}
      {(card.tags.length > 0 || card.due) && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
          {card.tags.map((t) => (
            <span key={t} className="rounded-full bg-brand-50 px-2 py-0.5 font-medium text-brand-600 dark:bg-brand-500/15 dark:text-brand-50">
              #{t}
            </span>
          ))}
          {card.due && (
            <span className={`ml-auto ${overdue ? 'font-semibold text-rose-600 dark:text-rose-400' : 'text-slate-500 dark:text-slate-400'}`}>
              📅 {card.due}
              {overdue && ' · overdue'}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

/** A draggable, focusable card. Pointer/touch drag comes from dnd-kit; keys are handled by the board. */
export function CardItem({ card, focused, onOpen, onKey }: Props) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: card.id });
  const ref = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (focused) ref.current?.focus();
  }, [focused]);

  return (
    <article
      ref={(el) => {
        setNodeRef(el);
        ref.current = el;
      }}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      {...attributes}
      {...listeners}
      aria-roledescription="draggable card"
      aria-label={`${card.title}, ${card.priority} priority`}
      data-testid="card"
      onClick={() => onOpen?.(card.id)}
      onKeyDown={(e) => onKey?.(card.id, e)}
      className={`cursor-grab touch-none rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-brand-500 active:cursor-grabbing ${isDragging ? 'opacity-40' : ''}`}
    >
      <CardView card={card} />
    </article>
  );
}
