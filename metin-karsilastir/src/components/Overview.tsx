import { useMemo } from 'react';
import type { Row } from '../engine/rows';

interface Props {
  rows: Row[];
  first: number;
  last: number;
  isMoved: (side: 'old' | 'new', line: number) => boolean;
  onJump: (row: number) => void;
}

/** The whole comparison as a narrow strip. Changes are grouped into a few hundred steps, however long the text is. */
const STEPS = 250;

export function Overview({ rows, first, last, isMoved, onJump }: Props) {
  const paths = useMemo(() => {
    const steps = Math.min(STEPS, Math.max(rows.length, 40));
    const at = (row: number) => Math.floor((row / Math.max(rows.length, 40)) * steps);
    const marks = { old: new Set<number>(), new: new Set<number>(), movedOld: new Set<number>(), movedNew: new Set<number>() };
    rows.forEach((row, i) => {
      const old = row.type === 'split' ? row.a : row.type === 'old' ? row.line : -1;
      const now = row.type === 'split' ? row.b : row.type === 'new' ? row.line : -1;
      if (old >= 0) marks[isMoved('old', old) ? 'movedOld' : 'old'].add(at(i));
      if (now >= 0) marks[isMoved('new', now) ? 'movedNew' : 'new'].add(at(i));
    });
    const draw = (set: Set<number>, x: number) => [...set].map((y) => `M${x} ${(y / steps) * 100}h1v${100 / steps}h-1z`).join('');
    return { old: draw(marks.old, 0), new: draw(marks.new, 1), moved: draw(marks.movedOld, 0) + draw(marks.movedNew, 1) };
  }, [rows, isMoved]);
  const total = Math.max(rows.length, 40);

  return (
    // The same is possible with the scroll bar and the arrow keys, so this strip is for the mouse only.
    <div
      className="hidden w-6 shrink-0 cursor-pointer touch-none border-l border-line bg-bar sm:block"
      aria-hidden
      onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
      onPointerMove={(event) => event.buttons === 1 && onJump(rowAt(event, total))}
      onClick={(event) => onJump(rowAt(event, total))}
    >
      <svg viewBox="0 0 2 100" preserveAspectRatio="none" className="block h-full w-full">
        <path d={paths.old} fill="var(--old)" />
        <path d={paths.new} fill="var(--new)" />
        <path d={paths.moved} fill="var(--moved)" />
        <rect x="0" width="2" y={(first / total) * 100} height={((last - first + 1) / total) * 100} fill="var(--ink)" fillOpacity=".14" />
      </svg>
    </div>
  );
}

function rowAt(event: React.PointerEvent | React.MouseEvent, total: number) {
  const box = event.currentTarget.getBoundingClientRect();
  return Math.floor(Math.min(Math.max((event.clientY - box.top) / box.height, 0), 1) * total);
}
