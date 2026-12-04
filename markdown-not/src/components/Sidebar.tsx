import { useMemo, type Ref } from 'react';
import { deriveTitle, excerpt, parseQuery, relativeTime, searchNotes, tagCounts, toggleTagInQuery, type Note } from '../lib/notes';
import { PinIcon, PlusIcon, SearchIcon } from './Icons';

interface Props {
  notes: Note[];
  selectedId: string | null;
  query: string;
  onQueryChange: (q: string) => void;
  onSelect: (id: string) => void;
  onNew: () => void;
  /** React 19: ref is a plain prop, no forwardRef needed. */
  ref?: Ref<HTMLInputElement>;
}

export function Sidebar({ notes, selectedId, query, onQueryChange, onSelect, onNew, ref }: Props) {
  const results = useMemo(() => searchNotes(notes, query), [notes, query]);
  const tags = useMemo(() => tagCounts(notes).slice(0, 12), [notes]);
  const activeTags = parseQuery(query).tags;

  return (
    <nav aria-label="Notes" className="flex h-full min-h-0 flex-col">
      <div className="space-y-3 px-3 pt-3 pb-2">
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
          <input
            ref={ref}
            type="search"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onQueryChange('');
              if (e.key === 'Enter' && results[0]) onSelect(results[0].id);
            }}
            placeholder="Search notes or #tag"
            aria-label="Search notes"
            aria-keyshortcuts="/"
            className="h-10 w-full rounded-xl border border-slate-200 bg-white pr-10 pl-9 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/30 dark:border-slate-700 dark:bg-slate-900"
          />
          <kbd className="pointer-events-none absolute top-1/2 right-3 hidden -translate-y-1/2 rounded border border-slate-300 px-1.5 text-[11px] text-slate-400 sm:block dark:border-slate-600">/</kbd>
        </div>
        {tags.length > 0 && (
          <ul className="flex flex-wrap gap-1.5" aria-label="Filter by tag">
            {tags.map(([tag, count]) => {
              const active = activeTags.includes(tag);
              return (
                <li key={tag}>
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => onQueryChange(toggleTagInQuery(query, tag))}
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium focus-visible:outline-2 focus-visible:outline-teal-500 ${
                      active ? 'bg-teal-600 text-white' : 'bg-slate-200/80 text-slate-600 hover:bg-slate-300/80 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                    }`}
                  >
                    #{tag} <span className="opacity-60">{count}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <p className="px-4 pb-1 text-xs font-medium text-slate-400" aria-live="polite">
        {query.trim() ? `${results.length} of ${notes.length} notes` : `${notes.length} ${notes.length === 1 ? 'note' : 'notes'}`}
      </p>

      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-24 md:pb-3">
        {notes.length === 0 ? (
          <div className="mx-2 mt-6 rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500 dark:border-slate-700">
            <p className="font-medium text-slate-700 dark:text-slate-200">No notes yet</p>
            <p className="mt-1">Your notes are stored on this device and work offline.</p>
            <button type="button" onClick={onNew} className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3 py-2 font-semibold text-white hover:bg-teal-700">
              <PlusIcon /> Write your first note
            </button>
          </div>
        ) : results.length === 0 ? (
          <div className="mx-2 mt-6 p-4 text-center text-sm text-slate-500">
            <p>No notes match “{query.trim()}”.</p>
            <button type="button" onClick={() => onQueryChange('')} className="mt-2 font-semibold text-teal-600 hover:underline dark:text-teal-400">
              Clear search
            </button>
          </div>
        ) : (
          <ul className="space-y-1">
            {results.map((n) => {
              const selected = n.id === selectedId;
              const preview = excerpt(n.body, 90);
              return (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(n.id)}
                    aria-current={selected ? 'true' : undefined}
                    className={`w-full rounded-xl px-3 py-2.5 text-left focus-visible:outline-2 focus-visible:outline-teal-500 ${
                      selected ? 'bg-teal-50 ring-1 ring-teal-500/40 dark:bg-teal-950/50' : 'hover:bg-slate-200/60 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <span className="flex items-center gap-1.5">
                      {n.pinned && <PinIcon width={13} height={13} className="shrink-0 text-teal-600 dark:text-teal-400" aria-label="Pinned" />}
                      <span className="truncate text-sm font-semibold">{deriveTitle(n.body)}</span>
                    </span>
                    {preview && <span className="mt-0.5 line-clamp-2 block text-xs text-slate-500 dark:text-slate-400">{preview}</span>}
                    <span className="mt-1 flex items-center gap-2 text-[11px] text-slate-400">
                      <span>{relativeTime(n.updatedAt)}</span>
                      {n.tags.slice(0, 3).map((t) => (
                        <span key={t} className="text-teal-700/80 dark:text-teal-400/80">
                          #{t}
                        </span>
                      ))}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </nav>
  );
}
