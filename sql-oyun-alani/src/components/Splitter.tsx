import type { PointerEvent } from 'react';

const MIN = 15;
const MAX = 80;

/** Draggable divider between editor and results. Also moves with the arrow keys. */
export function Splitter({ value, onChange }: { value: number; onChange(percent: number): void }) {
  const set = (percent: number) => onChange(Math.round(Math.max(MIN, Math.min(MAX, percent))));
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const box = event.currentTarget.parentElement!.getBoundingClientRect();
    set(((event.clientY - box.top) / box.height) * 100);
  };
  return (
    <div
      role="separator"
      aria-label="Editor height"
      aria-orientation="horizontal"
      aria-valuenow={value}
      aria-valuemin={MIN}
      aria-valuemax={MAX}
      tabIndex={0}
      onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
      onPointerMove={onPointerMove}
      onKeyDown={(event) => {
        if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
        event.preventDefault();
        set(value + (event.key === 'ArrowDown' ? 4 : -4));
      }}
      className="h-1.5 shrink-0 cursor-row-resize touch-none bg-line hover:bg-accent focus-visible:bg-accent"
    />
  );
}
