const ITEMS = [
  { label: 'Start', swatch: 'rounded-full bg-emerald-500' },
  { label: 'Goal', swatch: 'rounded-full bg-rose-500' },
  { label: 'Wall', swatch: 'bg-slate-800 dark:bg-slate-400' },
  { label: 'Heavy (cost ×5)', swatch: 'bg-amber-100 ring-2 ring-inset ring-amber-600 dark:bg-amber-950 dark:ring-amber-500' },
  { label: 'Explored', swatch: 'bg-gradient-to-r from-teal-200 to-indigo-300 dark:from-teal-800 dark:to-indigo-800' },
  { label: 'Path', swatch: 'bg-amber-400' },
];

export function Legend() {
  return (
    <ul aria-label="Legend" className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-slate-600 dark:text-slate-400">
      {ITEMS.map((it) => (
        <li key={it.label} className="flex items-center gap-1.5">
          <span aria-hidden className={`inline-block size-3.5 ${it.swatch}`} />
          {it.label}
        </li>
      ))}
    </ul>
  );
}
