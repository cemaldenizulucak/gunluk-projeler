import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { colOf, rowOf, WALL, WEIGHT, type Cell } from '../lib/grid';
import { drawBoard, PALETTES } from '../lib/draw';
import { SPEED_STEPS, TOOL_VALUE, useLab } from '../lib/store';

type DragMode = { kind: 'start' | 'goal' } | { kind: 'paint'; value: Cell };

const MAX_CELL = 30;

function describe(cell: number, start: number, goal: number, value: number | undefined) {
  if (cell === start) return 'start';
  if (cell === goal) return 'goal';
  return value === WALL ? 'wall' : value === WEIGHT ? 'heavy cell' : 'empty';
}

/** The board: canvas drawing, mouse/touch editing and full keyboard control. */
export function GridCanvas() {
  const grid = useLab((s) => s.grid);
  const result = useLab((s) => s.result);
  const frame = useLab((s) => s.frame);
  const status = useLab((s) => s.status);
  const theme = useLab((s) => s.theme);
  const tool = useLab((s) => s.tool);
  const speed = useLab((s) => s.speed);
  const paint = useLab((s) => s.paint);
  const moveEndpoint = useLab((s) => s.moveEndpoint);

  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(800);
  const [cursor, setCursor] = useState(grid.start);
  const [focused, setFocused] = useState(false);
  const [announce, setAnnounce] = useState('');
  const drag = useRef<DragMode | null>(null);
  const last = useRef<number | null>(null);

  const cell = Math.max(8, Math.min(MAX_CELL, Math.floor(width / grid.cols)));
  const safeCursor = cursor < grid.cells.length ? cursor : grid.start;

  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth || 800);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const frameInfo = useMemo(() => {
    const visited = result?.visited ?? [];
    const path = result?.path ?? [];
    const shownVisited = Math.min(frame, visited.length);
    return { visited, path, shownVisited, shownPath: Math.max(0, frame - visited.length) };
  }, [result, frame]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = grid.cols * cell * dpr;
    canvas.height = grid.rows * cell * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawBoard(ctx, grid, cell, PALETTES[theme], {
      ...frameInfo,
      glow: status === 'running' || status === 'paused' ? SPEED_STEPS[speed] * 4 : 0,
      cursor: focused ? safeCursor : null,
    });
  }, [grid, cell, theme, frameInfo, status, speed, focused, safeCursor]);

  const cellAt = (e: PointerEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const c = Math.floor((e.clientX - rect.left) / cell);
    const r = Math.floor((e.clientY - rect.top) / cell);
    if (r < 0 || c < 0 || r >= grid.rows || c >= grid.cols) return null;
    return r * grid.cols + c;
  };

  /** Mode for a press on cell i: drag an endpoint, or paint/erase depending on the tool. */
  const modeFor = (i: number): DragMode => {
    const g = useLab.getState().grid;
    if (i === g.start) return { kind: 'start' };
    if (i === g.goal) return { kind: 'goal' };
    const value = TOOL_VALUE[tool];
    // Pressing on a cell that already has the tool's value erases instead (toggle).
    return { kind: 'paint', value: g.cells[i] === value ? 0 : value };
  };

  const apply = (mode: DragMode, i: number) => {
    if (mode.kind === 'paint') paint(i, mode.value);
    else moveEndpoint(mode.kind, i);
  };

  /** Fills the cells between two pointer samples so fast strokes leave no gaps. */
  const stroke = (from: number, to: number, mode: DragMode) => {
    const [r0, c0, r1, c1] = [rowOf(grid, from), colOf(grid, from), rowOf(grid, to), colOf(grid, to)];
    const steps = Math.max(Math.abs(r1 - r0), Math.abs(c1 - c0));
    for (let k = 1; k <= steps; k++) {
      const r = Math.round(r0 + ((r1 - r0) * k) / steps);
      const c = Math.round(c0 + ((c1 - c0) * k) / steps);
      apply(mode, r * grid.cols + c);
    }
  };

  const onPointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    const i = cellAt(e);
    if (i === null) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drag.current = modeFor(i);
    last.current = i;
    setCursor(i);
    if (drag.current.kind === 'paint') apply(drag.current, i);
  };
  const onPointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const mode = drag.current;
    const i = cellAt(e);
    if (!mode || i === null || i === last.current) return;
    if (mode.kind === 'paint' && last.current !== null) stroke(last.current, i, mode);
    else apply(mode, i);
    last.current = i;
  };
  const endDrag = () => {
    drag.current = null;
    last.current = null;
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const r = rowOf(grid, safeCursor);
    const c = colOf(grid, safeCursor);
    let next = safeCursor;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    switch (key) {
      case 'ArrowUp':
        next = Math.max(0, r - 1) * grid.cols + c;
        break;
      case 'ArrowDown':
        next = Math.min(grid.rows - 1, r + 1) * grid.cols + c;
        break;
      case 'ArrowLeft':
        next = r * grid.cols + Math.max(0, c - 1);
        break;
      case 'ArrowRight':
        next = r * grid.cols + Math.min(grid.cols - 1, c + 1);
        break;
      case ' ':
      case 'Enter': {
        const mode = modeFor(safeCursor);
        if (mode.kind === 'paint') apply(mode, safeCursor);
        break;
      }
      case 's':
        moveEndpoint('start', safeCursor);
        break;
      case 'g':
        moveEndpoint('goal', safeCursor);
        break;
      default:
        return;
    }
    e.preventDefault();
    e.stopPropagation();
    setCursor(next);
  };

  // Announce the cell under the keyboard cursor for screen readers.
  useEffect(() => {
    if (!focused) return;
    setAnnounce(
      `Row ${rowOf(grid, safeCursor) + 1}, column ${colOf(grid, safeCursor) + 1}: ${describe(safeCursor, grid.start, grid.goal, grid.cells[safeCursor])}`,
    );
  }, [focused, safeCursor, grid]);

  return (
    <div ref={wrapRef} className="w-full">
      <div
        role="application"
        aria-label="Grid editor. Arrow keys move the cursor, Space paints with the current tool, S places the start, G places the goal."
        aria-describedby="grid-cursor"
        tabIndex={0}
        onKeyDown={onKeyDown}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        className="mx-auto w-fit rounded-lg outline-none ring-offset-2 ring-offset-slate-100 focus-visible:ring-2 focus-visible:ring-teal-500 dark:ring-offset-slate-950"
      >
        <canvas
          ref={canvasRef}
          data-testid="board"
          style={{ width: grid.cols * cell, height: grid.rows * cell, touchAction: 'none' }}
          className="block cursor-crosshair rounded-lg shadow-sm ring-1 ring-slate-200 dark:ring-slate-800"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onPointerLeave={endDrag}
        />
      </div>
      <p id="grid-cursor" className="sr-only" aria-live="polite">
        {announce}
      </p>
    </div>
  );
}
