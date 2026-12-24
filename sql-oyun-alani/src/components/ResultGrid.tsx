import { useVirtualizer } from '@tanstack/react-virtual';
import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { compareValues } from '../engine/compare';
import type { Row, SqlValue } from '../engine/types';
import { formatCount, formatValue } from '../lib/format';

const ROW_HEIGHT = 30;
const CHAR_WIDTH = 7.9;

type Sort = { column: number; direction: 1 | -1 } | null;

/** Width from the header and the first rows: measuring all 50,000 would cost more than it gains. */
function columnWidths(columns: string[], rows: Row[]): number[] {
  const sample = rows.slice(0, 200);
  return columns.map((name, c) => {
    const longest = sample.reduce((max, row) => Math.max(max, formatValue(row[c]!).length), name.length + 2);
    return Math.round(Math.min(360, Math.max(64, longest * CHAR_WIDTH + 26)));
  });
}

function cellClass(value: SqlValue): string {
  if (value === null) return 'text-muted italic';
  if (typeof value === 'number' || typeof value === 'bigint') return 'text-right tabular';
  return value instanceof Uint8Array ? 'text-muted' : '';
}

export function ResultGrid({ columns, rows }: { columns: string[]; rows: Row[] }) {
  const scroller = useRef<HTMLDivElement>(null);
  const [sort, setSort] = useState<Sort>(null);
  const [active, setActive] = useState<{ row: number; column: number } | null>(null);

  const widths = useMemo(() => columnWidths(columns, rows), [columns, rows]);
  const numeric = useMemo(
    () => columns.map((_, c) => ['number', 'bigint'].includes(typeof rows.find((row) => row[c] !== null)?.[c])),
    [columns, rows],
  );
  const sorted = useMemo(() => {
    if (!sort) return rows;
    return rows.toSorted((a, b) => compareValues(a[sort.column]!, b[sort.column]!) * sort.direction);
  }, [rows, sort]);

  const virtualizer = useVirtualizer({
    count: sorted.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 12,
    scrollPaddingStart: ROW_HEIGHT, // the sticky header covers the first row's worth of space
    initialRect: { width: 800, height: 400 },
  });

  const numberWidth = Math.max(40, String(rows.length).length * 8 + 20);
  const total = widths.reduce((sum, width) => sum + width, numberWidth);
  const template = `${numberWidth}px ${widths.map((width) => `${width}px`).join(' ')}`;

  const activate = (row: number, column: number) => {
    const next = { row: Math.max(0, Math.min(sorted.length - 1, row)), column: Math.max(0, Math.min(columns.length - 1, column)) };
    setActive(next);
    virtualizer.scrollToIndex(next.row);
    const element = scroller.current;
    if (!element) return;
    const left = widths.slice(0, next.column).reduce((sum, width) => sum + width, numberWidth);
    if (left - numberWidth < element.scrollLeft) element.scrollLeft = left - numberWidth;
    else if (left + widths[next.column]! > element.scrollLeft + element.clientWidth) element.scrollLeft = left + widths[next.column]! - element.clientWidth;
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (sorted.length === 0 || event.target !== event.currentTarget) return;
    const { row, column } = active ?? { row: 0, column: 0 };
    const page = 10;
    const moves: Record<string, [number, number]> = {
      ArrowDown: [row + (active ? 1 : 0), column],
      ArrowUp: [row - 1, column],
      ArrowRight: [row, column + (active ? 1 : 0)],
      ArrowLeft: [row, column - 1],
      PageDown: [row + page, column],
      PageUp: [row - page, column],
      Home: event.ctrlKey ? [0, 0] : [row, 0],
      End: event.ctrlKey ? [sorted.length - 1, columns.length - 1] : [row, columns.length - 1],
    };
    const move = moves[event.key];
    if (move) {
      event.preventDefault();
      activate(...move);
    } else if (active && (event.ctrlKey || event.metaKey) && event.key === 'c' && getSelection()?.isCollapsed !== false) {
      const value = sorted[active.row]![active.column]!;
      void navigator.clipboard?.writeText(value === null ? '' : formatValue(value));
    }
  };

  const activeValue = active ? sorted[active.row]?.[active.column] : undefined;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        ref={scroller}
        role="grid"
        aria-label="Query result"
        aria-rowcount={sorted.length + 1}
        aria-colcount={columns.length}
        aria-activedescendant={active ? `cell-${active.row}-${active.column}` : undefined}
        tabIndex={0}
        onKeyDown={onKeyDown}
        className="min-h-0 flex-1 overflow-auto font-mono text-[13px] outline-offset-[-2px]"
      >
        <div style={{ width: total, height: virtualizer.getTotalSize() + ROW_HEIGHT }} className="relative">
          <div role="row" aria-rowindex={1} className="sticky top-0 z-10 grid border-b border-line bg-sunken" style={{ gridTemplateColumns: template, height: ROW_HEIGHT }}>
            <span />
            {columns.map((name, column) => {
              const direction = sort?.column === column ? sort.direction : 0;
              return (
                <div key={column} role="columnheader" aria-sort={direction === 1 ? 'ascending' : direction === -1 ? 'descending' : 'none'} className="min-w-0">
                  <button
                    type="button"
                    title={`Sort by ${name}`}
                    className={`flex h-full w-full items-center gap-1 px-3 font-semibold hover:bg-line/50 ${numeric[column] ? 'justify-end' : ''}`}
                    onClick={() => {
                      setSort(direction === 0 ? { column, direction: 1 } : direction === 1 ? { column, direction: -1 } : null);
                      setActive(null);
                    }}
                  >
                    <span className="truncate">{name}</span>
                    {direction !== 0 && <span aria-hidden="true" className="text-accent">{direction === 1 ? '↑' : '↓'}</span>}
                  </button>
                </div>
              );
            })}
          </div>
          {virtualizer.getVirtualItems().map((item) => (
            <div
              key={item.index}
              role="row"
              aria-rowindex={item.index + 2}
              className="absolute left-0 grid w-full border-b border-line/60 hover:bg-sunken"
              style={{ gridTemplateColumns: template, height: ROW_HEIGHT, top: item.start + ROW_HEIGHT }}
            >
              <span className="self-center pr-2 text-right text-xs text-muted select-none tabular">{item.index + 1}</span>
              {sorted[item.index]!.map((value, column) => {
                const isActive = active?.row === item.index && active.column === column;
                return (
                  <div
                    key={column}
                    id={`cell-${item.index}-${column}`}
                    role="gridcell"
                    aria-selected={isActive}
                    onClick={() => setActive({ row: item.index, column })}
                    className={`truncate px-3 leading-[29px] ${cellClass(value)} ${isActive ? 'outline-2 -outline-offset-2 outline-accent' : ''}`}
                  >
                    {formatValue(value)}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
      {active && activeValue !== undefined && (
        <div className="flex max-h-28 gap-3 overflow-auto border-t border-line bg-sunken px-3 py-2 text-xs">
          <span className="shrink-0 font-semibold">
            {columns[active.column]} <span className="font-normal text-muted">row {formatCount(active.row + 1)}</span>
          </span>
          <span className="font-mono break-words whitespace-pre-wrap">{formatValue(activeValue)}</span>
        </div>
      )}
    </div>
  );
}
