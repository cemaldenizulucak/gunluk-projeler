import { useEffect, useRef, useState, type FormEvent } from 'react';
import { PRIORITIES, type Card, type CardInput, type Priority } from '../lib/board';

interface Props {
  open: boolean;
  card: Card | null; // null = new card
  onSave: (input: CardInput) => void; // may throw a validation error
  onDelete: () => void;
  onClose: () => void;
}

const field =
  'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/30 dark:border-slate-700 dark:bg-slate-800';

/** Add / edit form inside a native <dialog>: focus trap, Esc to close and backdrop for free. */
export function CardDialog({ open, card, onSave, onDelete, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal?.() ?? d.setAttribute('open', '');
    if (!open && d.open) d.close?.() ?? d.removeAttribute('open');
    setError('');
  }, [open]);

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    try {
      onSave({
        title: String(f.get('title') ?? ''),
        description: String(f.get('description') ?? ''),
        priority: String(f.get('priority')) as Priority,
        due: String(f.get('due') ?? ''),
        tags: String(f.get('tags') ?? ''),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="dialog-title"
      className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-2xl bg-white p-0 text-slate-900 shadow-2xl dark:bg-slate-900 dark:text-slate-100"
    >
      {open && (
        <form onSubmit={submit} noValidate className="flex flex-col gap-4 p-6" key={card?.id ?? 'new'}>
          <h2 id="dialog-title" className="text-lg font-bold">
            {card ? 'Edit card' : 'New card'}
          </h2>
          <label className="text-sm font-medium">
            Title
            <input name="title" defaultValue={card?.title} maxLength={120} autoComplete="off" autoFocus className={field} />
          </label>
          <label className="text-sm font-medium">
            Description
            <textarea name="description" defaultValue={card?.description} rows={3} maxLength={2000} className={field} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-sm font-medium">
              Priority
              <select name="priority" defaultValue={card?.priority ?? 'medium'} className={field}>
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p[0]!.toUpperCase() + p.slice(1)}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm font-medium">
              Due date
              <input name="due" type="date" defaultValue={card?.due} className={field} />
            </label>
          </div>
          <label className="text-sm font-medium">
            Tags <span className="font-normal text-slate-500">(comma separated)</span>
            <input name="tags" defaultValue={card?.tags.join(', ')} placeholder="ui, bug" autoComplete="off" className={field} />
          </label>
          <p role="alert" className="min-h-5 text-sm text-rose-600 dark:text-rose-400">
            {error}
          </p>
          <div className="flex items-center gap-2">
            {card && (
              <button type="button" onClick={onDelete} className="rounded-lg px-3 py-2 text-sm font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10">
                Delete
              </button>
            )}
            <span className="flex-1" />
            <button type="button" onClick={onClose} className="rounded-lg px-4 py-2 text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800">
              Cancel
            </button>
            <button type="submit" className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-500">
              Save
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}
