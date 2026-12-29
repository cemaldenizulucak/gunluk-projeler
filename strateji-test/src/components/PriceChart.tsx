import { useEffect, useEffectEvent, useMemo, useRef } from 'react';
import { KINDS, operandKey, operandLabel, type GetLine } from '../engine/indicators';
import type { Candles, Operand, Result, Setup } from '../engine/types';
import { fmtBig, fmtDate, fmtFixed, fmtPrice } from '../lib/format';
import { Icon } from './Icon';
import { ticks, useCanvas, type Colors } from './useCanvas';

export interface View { start: number; count: number }
const MIN_BARS_SHOWN = 20;
const MAX_BARS_SHOWN = 3000;
export const AXIS = 64;
const PANE = 84;
const FOOT = 22;

export function fitView({ start, count }: View, total: number): View {
  const kept = Math.min(Math.max(count, MIN_BARS_SHOWN), MAX_BARS_SHOWN, total);
  return { count: kept, start: Math.min(Math.max(start, 0), total - kept) };
}

type PaneName = NonNullable<(typeof KINDS)['close']['pane']>;
interface Line { key: string; label: string; pane: PaneName; values: Float64Array; color: keyof Colors; dashed: boolean }

/** The lines that the rules use, plus the fixed numbers they are compared with. */
function collect(setup: Setup, line: GetLine) {
  const lines: Line[] = [];
  const levels: { pane: PaneName; value: number }[] = [];
  const add = (o: Operand) => {
    const { pane, args } = KINDS[o.kind];
    const key = operandKey(o);
    if (!pane || (pane === 'price' && !args.length) || lines.some((l) => l.key === key)) return;
    lines.push({ key, label: operandLabel(o), pane, values: line(o), color: `s${(lines.length % 3) + 1}` as keyof Colors, dashed: lines.length >= 3 });
  };
  for (const { left, right } of [...setup.entry.rules, ...setup.exit.rules]) {
    add(left);
    add(right);
    const pane = KINDS[left.kind].pane;
    if (right.kind === 'number' && pane) levels.push({ pane, value: right.args[0]! });
  }
  return { lines, levels, panes: [...new Set(lines.map((l) => l.pane))].filter((p) => p !== 'price') };
}

interface Props {
  candles: Candles;
  result: Result;
  setup: Setup;
  line: GetLine;
  view: View;
  onView(view: View): void;
  /** The bar under the pointer, shared with the account chart. */
  bar: number | null;
  onBar(bar: number | null): void;
  selected: number | null;
  withClock: boolean;
}

export function PriceChart({ candles, result, setup, line, view, onView, bar, onBar, selected, withClock }: Props) {
  const total = candles.time.length;
  const { lines, levels, panes } = useMemo(() => collect(setup, line), [setup, line]);
  const start = Math.floor(view.start);
  const end = Math.min(total, Math.ceil(view.start + view.count));

  const { ref, width } = useCanvas((ctx, w, h, colors) => {
    const plot = w - AXIS;
    const step = plot / view.count;
    const x = (i: number) => (i - view.start + 0.5) * step;
    const priceHeight = h - FOOT - panes.length * PANE;

    const drawPane = (name: PaneName, top: number, size: number) => {
      const own = lines.filter((l) => l.pane === name);
      let low = name === 'rsi' ? 0 : name === 'volume' ? 0 : Infinity;
      let high = name === 'rsi' ? 100 : -Infinity;
      const include = (v: number) => { if (v < low) low = v; if (v > high) high = v; };
      for (let i = start; i < end; i++) {
        if (name === 'price') { include(candles.low[i]!); include(candles.high[i]!); }
        for (const l of own) include(l.values[i]!);
      }
      if (name !== 'price') for (const l of levels) if (l.pane === name) include(l.value);
      if (!(high >= low)) return;
      const room = name === 'rsi' ? 0 : (high - low || Math.abs(high) || 1) * 0.05;
      low -= name === 'volume' ? 0 : room;
      high += room;
      const pad = name === 'price' ? 14 : 6;
      const y = (v: number) => top + pad + ((high - v) / (high - low)) * (size - 2 * pad);
      const marks = name === 'rsi' ? [30, 50, 70] : ticks(low, high, name === 'price' ? size / 60 : 2);
      // As many decimals as the distance between two marks needs, so small prices fit beside the chart.
      const digits = marks.length > 1 ? Math.min(12, Math.max(0, -Math.floor(Math.log10(marks[1]! - marks[0]!) + 1e-9))) : 2;
      const format = (v: number) => (name === 'volume' ? fmtBig(v) : fmtFixed(v, digits));

      ctx.lineWidth = 1;
      ctx.strokeStyle = colors.line;
      ctx.fillStyle = colors.muted;
      for (const tick of marks) {
        const at = Math.round(y(tick)) + 0.5;
        ctx.beginPath();
        ctx.moveTo(0, at);
        ctx.lineTo(plot, at);
        ctx.stroke();
        ctx.fillText(format(tick), plot + 8, at);
      }

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, top, plot, size);
      ctx.clip();
      if (name === 'price') {
        drawTrades(ctx, y, colors, 'under');
        drawCandles(ctx, y, step, x, colors);
      }
      for (const l of levels) {
        if (l.pane !== name) continue;
        ctx.setLineDash([2, 3]);
        ctx.strokeStyle = colors.ink;
        ctx.beginPath();
        ctx.moveTo(0, y(l.value));
        ctx.lineTo(plot, y(l.value));
        ctx.stroke();
      }
      ctx.lineWidth = 2;
      for (const l of own) {
        ctx.setLineDash(l.dashed ? [6, 4] : []);
        ctx.strokeStyle = colors[l.color];
        ctx.beginPath();
        let pen = false;
        for (let i = Math.max(0, start - 1); i < Math.min(total, end + 1); i++) {
          const v = l.values[i]!;
          if (Number.isNaN(v)) continue;
          if (pen) ctx.lineTo(x(i), y(v));
          else ctx.moveTo(x(i), y(v));
          pen = true;
        }
        ctx.stroke();
      }
      ctx.setLineDash([]);
      if (name === 'price') drawTrades(ctx, y, colors, 'over');
      ctx.restore();

      if (name !== 'price') {
        ctx.strokeStyle = colors.edge;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, top + 0.5);
        ctx.lineTo(w, top + 0.5);
        ctx.stroke();
      }
    };

    /** Rising bars are hollow and falling bars are filled, as on a printed chart. */
    function drawCandles(c: CanvasRenderingContext2D, y: (v: number) => number, gap: number, at: (i: number) => number, col: Colors) {
      const body = Math.max(1, Math.floor(gap * 0.7));
      c.lineWidth = 1;
      c.strokeStyle = col.ink;
      for (let i = start; i < end; i++) {
        const rising = candles.close[i]! >= candles.open[i]!;
        const middle = Math.round(at(i)) + 0.5;
        const top = y(Math.max(candles.open[i]!, candles.close[i]!));
        const size = Math.max(1, y(Math.min(candles.open[i]!, candles.close[i]!)) - top);
        c.globalAlpha = body < 3 && rising ? 0.45 : 1;
        c.beginPath();
        c.moveTo(middle, y(candles.high[i]!));
        c.lineTo(middle, y(candles.low[i]!));
        c.stroke();
        c.globalAlpha = 1;
        if (body < 3) continue;
        c.fillStyle = rising ? col.page : col.ink;
        c.fillRect(middle - body / 2, top, body, size);
        c.strokeRect(middle - body / 2, top, body, size);
      }
    }

    function drawTrades(c: CanvasRenderingContext2D, y: (v: number) => number, col: Colors, layer: 'under' | 'over') {
      const up = setup.direction === 'long' ? 1 : -1;
      result.trades.forEach((t, index) => {
        if (t.exitBar < start || t.entryBar > end) return;
        const [x1, x2] = [x(t.entryBar), x(t.exitBar)];
        const color = t.profit > 0 ? col.gain : col.loss;
        if (layer === 'under') {
          c.fillStyle = color;
          c.globalAlpha = index === selected ? 0.3 : 0.12;
          c.fillRect(x1 - step / 2, 0, x2 - x1 + step, priceHeight);
          c.globalAlpha = 1;
          return;
        }
        c.strokeStyle = color;
        c.lineWidth = index === selected ? 3 : 2;
        c.beginPath();
        c.moveTo(x1, y(t.entryPrice));
        c.lineTo(x2, y(t.exitPrice));
        c.stroke();
        if (step < 1.5 && index !== selected) return;
        c.fillStyle = color;
        c.strokeStyle = col.page;
        c.lineWidth = 2;
        // A triangle in the direction of the trade marks the entry, a square the exit.
        const e = y(t.entryPrice);
        c.beginPath();
        c.moveTo(x1, e - 6 * up);
        c.lineTo(x1 - 6, e + 5 * up);
        c.lineTo(x1 + 6, e + 5 * up);
        c.closePath();
        c.stroke();
        c.fill();
        c.beginPath();
        c.rect(x2 - 4, y(t.exitPrice) - 4, 8, 8);
        c.stroke();
        c.fill();
      });
    }

    drawPane('price', 0, priceHeight);
    panes.forEach((p, i) => drawPane(p, priceHeight + i * PANE, PANE));

    ctx.fillStyle = colors.muted;
    ctx.textAlign = 'center';
    const every = Math.max(1, Math.ceil(110 / step));
    for (let i = Math.ceil(start / every) * every; i < end; i += every) {
      const at = x(i);
      if (at > 45 && at < plot - 40) ctx.fillText(fmtDate(candles.time[i]!, withClock && view.count < 400).replace(/ \d{4},/, ','), at, h - FOOT / 2);
    }
    ctx.textAlign = 'left';

    if (bar !== null && bar >= start && bar < end) {
      ctx.strokeStyle = colors.edge;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(Math.round(x(bar)) + 0.5, 0);
      ctx.lineTo(Math.round(x(bar)) + 0.5, h - FOOT);
      ctx.stroke();
    }
  });

  const plot = Math.max(1, width - AXIS);
  const barAt = (clientX: number) => {
    const at = Math.floor(view.start + ((clientX - ref.current!.getBoundingClientRect().left) / plot) * view.count);
    return Math.min(end - 1, Math.max(start, at));
  };
  const zoom = (factor: number, anchor = view.start + view.count / 2) => {
    const { count } = fitView({ start: 0, count: view.count * factor }, total);
    onView(fitView({ count, start: anchor - ((anchor - view.start) / view.count) * count }, total));
  };

  // Listened to by hand: React's wheel listener is passive and can't stop the page from zooming.
  const onWheel = useEffectEvent((e: WheelEvent) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.006), barAt(e.clientX));
    } else if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
      e.preventDefault();
      onView(fitView({ ...view, start: view.start + (e.deltaX / plot) * view.count }, total));
    }
  });
  useEffect(() => {
    const canvas = ref.current!;
    const listener = (e: WheelEvent) => onWheel(e);
    canvas.addEventListener('wheel', listener, { passive: false });
    return () => canvas.removeEventListener('wheel', listener);
  }, [ref]);

  const drag = useRef<{ x: number; start: number } | null>(null);
  const read = bar ?? end - 1;
  const moveBar = (to: number) => {
    const next = Math.min(total - 1, Math.max(0, to));
    onBar(next);
    if (next < view.start) onView(fitView({ ...view, start: next }, total));
    else if (next >= view.start + view.count - 1) onView(fitView({ ...view, start: next - view.count + 1 }, total));
  };
  const date = fmtDate(candles.time[read]!, withClock);

  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <dl className="flex min-h-10 flex-wrap items-center gap-x-4 gap-y-0.5 text-sm tabular-nums">
          <div className="font-medium">{date}</div>
          {(['open', 'high', 'low', 'close'] as const).map((k) => (
            <div key={k} className="flex gap-1"><dt className="text-muted capitalize">{k}</dt><dd>{fmtPrice(candles[k][read]!)}</dd></div>
          ))}
          {lines.map((l) => (
            <div key={l.key} className="flex items-center gap-1.5">
              <svg className="h-0.5 w-4" aria-hidden><line x1="0" x2="16" y1="1" y2="1" stroke={`var(--${l.color})`} strokeWidth="2" strokeDasharray={l.dashed ? '6 4' : undefined} /></svg>
              <dt className="text-muted">{l.label}</dt><dd>{(l.pane === 'volume' ? fmtBig : fmtPrice)(l.values[read]!)}</dd>
            </div>
          ))}
        </dl>
        <div className="flex shrink-0">
          <button className="btn btn-quiet btn-icon" aria-label="Zoom out" title="Zoom out" onClick={() => zoom(1.5)}><Icon name="minus" /></button>
          <button className="btn btn-quiet btn-icon" aria-label="Zoom in" title="Zoom in" onClick={() => zoom(1 / 1.5)}><Icon name="plus" /></button>
        </div>
      </div>
      <canvas
        ref={ref}
        className="block w-full cursor-crosshair touch-pan-y select-none"
        style={{ height: 340 + panes.length * PANE }}
        tabIndex={0}
        role="slider"
        aria-label="Price chart with trades. Arrow keys move by bar, plus and minus zoom."
        aria-valuemin={1}
        aria-valuemax={total}
        aria-valuenow={read + 1}
        aria-valuetext={`${date}, close ${fmtPrice(candles.close[read]!)}`}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          drag.current = { x: e.clientX, start: view.start };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (drag.current) onView(fitView({ ...view, start: drag.current.start - ((e.clientX - drag.current.x) / plot) * view.count }, total));
          onBar(barAt(e.clientX));
        }}
        onPointerUp={() => { drag.current = null; }}
        onPointerCancel={() => { drag.current = null; }}
        onPointerLeave={() => onBar(null)}
        onBlur={() => onBar(null)}
        onKeyDown={(e) => {
          const far = e.shiftKey ? 10 : 1;
          if (e.key === 'ArrowLeft') moveBar(read - far);
          else if (e.key === 'ArrowRight') moveBar(read + far);
          else if (e.key === 'Home') moveBar(0);
          else if (e.key === 'End') moveBar(total - 1);
          else if (e.key === '+' || e.key === '=') zoom(1 / 1.5, read);
          else if (e.key === '-') zoom(1.5, read);
          else return;
          e.preventDefault();
        }}
      />
    </div>
  );
}
