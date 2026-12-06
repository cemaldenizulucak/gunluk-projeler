import { COLOR_RANGE, colorFor } from '../lib/market';
import type { Period } from '../lib/types';

export function Legend({ period }: { period: Period }) {
  const m = COLOR_RANGE[period];
  const stops = [-m, -m / 2, 0, m / 2, m];
  return (
    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400" aria-label={`Colour scale from −${m}% to +${m}%`}>
      <span className="tabular">−{m}%</span>
      <div className="flex h-3 w-40 overflow-hidden rounded-sm">
        {stops.map((s) => (
          <span key={s} className="flex-1" style={{ backgroundColor: colorFor(s, period) }} />
        ))}
      </div>
      <span className="tabular">+{m}%</span>
    </div>
  );
}
