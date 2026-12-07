import { STATUS_TEXT, statusTone, type StatusTone } from '../lib/format';

const TONE: Record<StatusTone, string> = {
  info: 'bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200',
  success: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300',
  redirect: 'bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300',
  client: 'bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-300',
  server: 'bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300',
};

export function StatusBadge({ status, statusText, compact = false }: { status: number; statusText?: string; compact?: boolean }) {
  const text = statusText || STATUS_TEXT[status] || '';
  return (
    <span className={`tabular inline-flex items-center rounded px-1.5 py-0.5 font-mono text-xs font-semibold ${TONE[statusTone(status)]}`}>
      {status}
      {!compact && text ? ` ${text}` : ''}
    </span>
  );
}
