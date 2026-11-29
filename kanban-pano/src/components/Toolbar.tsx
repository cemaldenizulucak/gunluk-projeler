import { forwardRef } from 'react';
import { PRIORITIES, type Filters, type Priority } from '../lib/board';

interface Props {
  filters: Filters;
  tags: string[];
  onChange: (f: Filters) => void;
}

const control =
  'rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/30 dark:border-slate-700 dark:bg-slate-900';

export const Toolbar = forwardRef<HTMLInputElement, Props>(function Toolbar({ filters, tags, onChange }, searchRef) {
  return (
    <section aria-label="Filters" className="flex flex-wrap items-center gap-2">
      <input
        ref={searchRef}
        type="search"
        value={filters.query}
        onChange={(e) => onChange({ ...filters, query: e.target.value })}
        placeholder="Search cards…  ( / )"
        aria-label="Search cards"
        className={`${control} w-full sm:w-auto sm:max-w-xs sm:flex-1`}
      />
      <select aria-label="Filter by priority" value={filters.priority} onChange={(e) => onChange({ ...filters, priority: e.target.value as Priority | '' })} className={control}>
        <option value="">All priorities</option>
        {PRIORITIES.map((p) => (
          <option key={p} value={p}>
            {p[0]!.toUpperCase() + p.slice(1)}
          </option>
        ))}
      </select>
      <select aria-label="Filter by tag" value={filters.tag} onChange={(e) => onChange({ ...filters, tag: e.target.value })} className={control}>
        <option value="">All tags</option>
        {tags.map((t) => (
          <option key={t} value={t}>
            #{t}
          </option>
        ))}
      </select>
      <p className="hidden text-xs text-slate-500 lg:block dark:text-slate-400">
        Focus a card: <Kbd>←</Kbd> <Kbd>→</Kbd> move, <Kbd>↑</Kbd> <Kbd>↓</Kbd> reorder, <Kbd>Enter</Kbd> edit, <Kbd>Del</Kbd> delete
      </p>
    </section>
  );
});

const Kbd = ({ children }: { children: string }) => (
  <kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-800">{children}</kbd>
);
