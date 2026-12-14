import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { addShape, moveShapes, removeShapes, type Command } from '../lib/history';
import { BACKGROUND, drawSelection, drawShape, type Theme } from '../lib/render';
import {
  bounds,
  constrain,
  isDegenerate,
  newId,
  simplify,
  topmostAt,
  translate,
  type ColorToken,
  type Point,
  type Shape,
  type StrokeWidth,
} from '../lib/shapes';
import type { Tool } from '../lib/tools';

type Draft =
  | { type: 'shape'; shape: Shape; start: Point }
  | { type: 'erase'; ids: Set<string> }
  | { type: 'move'; id: string; start: Point; dx: number; dy: number };

interface Props {
  shapes: readonly Shape[];
  tool: Tool;
  color: ColorToken;
  width: StrokeWidth;
  fill: boolean;
  theme: Theme;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onCommit: (cmd: Command) => void;
}

export function BoardCanvas({ shapes, tool, color, width, fill, theme, selectedId, onSelect, onCommit }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const draft = useRef<Draft | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [tick, setTick] = useState(0);
  const redraw = () => setTick((t) => t + 1);

  // Keep the canvas the size of its box, in device pixels so lines stay sharp.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(size.w * dpr);
    canvas.height = Math.round(size.h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = BACKGROUND[theme];
    ctx.fillRect(0, 0, size.w, size.h);

    const d = draft.current;
    let selected: Shape | undefined;
    for (const s of shapes) {
      if (d?.type === 'erase' && d.ids.has(s.id)) continue;
      const shown = d?.type === 'move' && d.id === s.id ? translate(s, d.dx, d.dy) : s;
      if (shown.id === selectedId) selected = shown;
      drawShape(ctx, shown, theme);
    }
    if (d?.type === 'shape') drawShape(ctx, d.shape, theme);
    if (selected) drawSelection(ctx, bounds(selected), theme);
  }, [shapes, theme, selectedId, size, tick]);

  const toPoint = (e: ReactPointerEvent): Point => {
    const r = canvasRef.current!.getBoundingClientRect();
    return { x: Math.round((e.clientX - r.left) * 10) / 10, y: Math.round((e.clientY - r.top) * 10) / 10 };
  };

  const eraseAt = (d: Extract<Draft, { type: 'erase' }>, p: Point) => {
    const visible = shapes.filter((s) => !d.ids.has(s.id));
    const hit = topmostAt(visible, p, 8);
    if (hit) {
      d.ids.add(hit.id);
      redraw();
    }
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const p = toPoint(e);
    if (tool === 'select') {
      const hit = topmostAt(shapes, p);
      onSelect(hit?.id ?? null);
      draft.current = hit ? { type: 'move', id: hit.id, start: p, dx: 0, dy: 0 } : null;
      return;
    }
    if (tool === 'eraser') {
      const d: Draft = { type: 'erase', ids: new Set() };
      draft.current = d;
      eraseAt(d, p);
      return;
    }
    const base = { id: newId(), color, width };
    const shape: Shape =
      tool === 'pen'
        ? { ...base, kind: 'pen', points: [p] }
        : tool === 'line' || tool === 'arrow'
          ? { ...base, kind: tool, a: p, b: p }
          : { ...base, kind: tool, a: p, b: p, fill };
    draft.current = { type: 'shape', shape, start: p };
    redraw();
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const d = draft.current;
    if (!d) return;
    const p = toPoint(e);
    if (d.type === 'erase') return eraseAt(d, p);
    if (d.type === 'move') {
      d.dx = p.x - d.start.x;
      d.dy = p.y - d.start.y;
    } else if (d.shape.kind === 'pen') {
      d.shape = { ...d.shape, points: [...d.shape.points, p] };
    } else {
      d.shape = { ...d.shape, b: e.shiftKey ? constrain(d.shape.kind, d.start, p) : p };
    }
    redraw();
  };

  const finish = () => {
    const d = draft.current;
    draft.current = null;
    if (!d) return;
    if (d.type === 'erase' && d.ids.size > 0) onCommit(removeShapes(shapes, d.ids));
    else if (d.type === 'move' && (d.dx !== 0 || d.dy !== 0)) onCommit(moveShapes(new Set([d.id]), d.dx, d.dy));
    else if (d.type === 'shape') {
      const shape = d.shape.kind === 'pen' ? { ...d.shape, points: simplify(d.shape.points) } : d.shape;
      if (!isDegenerate(shape)) onCommit(addShape(shape));
    }
    redraw();
  };

  const cursor = tool === 'select' ? 'cursor-default' : tool === 'eraser' ? 'cursor-cell' : 'cursor-crosshair';

  return (
    <div ref={wrapRef} className="absolute inset-0">
      <canvas
        ref={canvasRef}
        data-testid="board"
        role="img"
        aria-label={`Drawing board with ${shapes.length} ${shapes.length === 1 ? 'shape' : 'shapes'}`}
        className={`block h-full w-full touch-none ${cursor}`}
        style={{ width: size.w || '100%', height: size.h || '100%' }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finish}
        onPointerCancel={finish}
      />
    </div>
  );
}
