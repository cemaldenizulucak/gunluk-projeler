import { score, type Axis, type Cell, type Metric } from '../engine/sweep';
import type { Stats } from '../engine/types';
import { fmtChange, fmtShare } from '../lib/format';

export const METRICS: Record<Metric, { label: string; format(s: Stats): string }> = {
  totalReturn: { label: 'Return', format: (s) => fmtChange(s.totalReturn) },
  sharpe: { label: 'Sharpe ratio', format: (s) => (s.sharpe === null ? '–' : s.sharpe.toFixed(2).replace('-', '−')) },
  maxDrawdown: { label: 'Largest drop', format: (s) => fmtShare(s.maxDrawdown) },
};

interface Props {
  title: string;
  part: 'first' | 'last';
  cells: Cell[];
  x: Axis;
  y: Axis | null;
  metric: Metric;
  /** The strongest colour stands for this score, in both maps. */
  scale: number;
  selected: number | null;
  onSelect(index: number): void;
}

/** One tab stop. Arrow keys move the selection, as in a spreadsheet. */
export function HeatMap({ title, part, cells, x, y, metric, scale, selected, onSelect }: Props) {
  const columns = x.values.length;
  const rows = y?.values ?? [null];
  const wide = columns <= 12;
  const color = (cell: Cell) => {
    const value = score(cell[part], metric);
    if (value === -Infinity) return 'var(--mid)';
    const strength = Math.min(1, Math.abs(value) / (scale || 1)) * 75;
    return `color-mix(in oklab, var(${value >= 0 ? '--gain' : '--loss'}) ${strength.toFixed(0)}%, var(--mid))`;
  };
  const short = (cell: Cell) => {
    const s = cell[part];
    if (metric === 'sharpe') return s.sharpe === null ? '–' : s.sharpe.toFixed(1).replace('-', '−');
    return `${Math.round((metric === 'totalReturn' ? s.totalReturn : s.maxDrawdown) * 100)}`.replace('-', '−');
  };
  const move = (key: string) => {
    const at = selected ?? 0;
    const column = at % columns;
    if (key === 'ArrowLeft') return column > 0 ? at - 1 : at;
    if (key === 'ArrowRight') return column < columns - 1 ? at + 1 : at;
    if (key === 'ArrowUp') return at - columns >= 0 ? at - columns : at;
    if (key === 'ArrowDown') return at + columns < cells.length ? at + columns : at;
    return null;
  };

  return (
    <figure className="min-w-0">
      <figcaption className="mb-2 font-medium">{title}</figcaption>
      <div className="grid gap-px text-xs tabular-nums" style={{ gridTemplateColumns: `${y ? '2.5rem' : '0'} repeat(${columns}, minmax(0, 1fr))` }}>
        <div
          className="col-start-2 grid gap-px" role="grid" tabIndex={0}
          aria-label={`${title}, ${METRICS[metric].label.toLowerCase()} for each setting`}
          aria-activedescendant={selected === null ? undefined : `${part}-${selected}`}
          style={{ gridColumnEnd: -1, gridTemplateColumns: 'subgrid' }}
          onKeyDown={(e) => {
            const next = move(e.key);
            if (next === null || !cells[next]) return;
            e.preventDefault();
            onSelect(next);
          }}
        >
          {rows.map((yValue, r) => (
            <div key={yValue ?? 'one'} role="row" className="contents">
              {x.values.map((xValue, c) => {
                const index = r * columns + c;
                const cell = cells[index];
                return (
                  <div
                    key={xValue} id={`${part}-${index}`} role="gridcell" aria-selected={index === selected}
                    aria-label={cell && `${x.param.label}: ${xValue}${y ? `, ${y.param.label}: ${yValue}` : ''}. ${METRICS[metric].format(cell[part])}`}
                    title={cell && METRICS[metric].format(cell[part])}
                    className={`flex h-7 cursor-pointer items-center justify-center overflow-hidden ${index === selected ? 'outline-3 -outline-offset-1 outline-ink z-1' : ''}`}
                    style={{ background: cell ? color(cell) : 'var(--panel)' }}
                    onClick={() => cell && onSelect(index)}
                  >
                    {cell && wide && short(cell)}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        {y && (
          <div className="col-start-1 row-start-1 grid auto-rows-[1.75rem] gap-px" aria-hidden>
            {y.values.map((v) => <div key={v} className="flex items-center text-muted">{v}</div>)}
          </div>
        )}
        <div className="col-start-2 grid text-muted" style={{ gridColumnEnd: -1, gridTemplateColumns: 'subgrid' }} aria-hidden>
          {x.values.map((v, i) => <div key={v} className="pt-1 text-center">{i % Math.ceil(columns / 12) === 0 && v}</div>)}
        </div>
      </div>
    </figure>
  );
}
