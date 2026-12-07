import type { Method } from '../lib/types';

export const METHOD_COLOR: Record<Method, string> = {
  GET: 'text-emerald-700 dark:text-emerald-400',
  POST: 'text-amber-700 dark:text-amber-400',
  PUT: 'text-sky-700 dark:text-sky-400',
  PATCH: 'text-violet-700 dark:text-violet-400',
  DELETE: 'text-rose-700 dark:text-rose-400',
  HEAD: 'text-slate-600 dark:text-slate-400',
  OPTIONS: 'text-slate-600 dark:text-slate-400',
};

export function MethodBadge({ method }: { method: Method }) {
  return <span className={`w-14 shrink-0 font-mono text-[11px] font-bold ${METHOD_COLOR[method]}`}>{method}</span>;
}
