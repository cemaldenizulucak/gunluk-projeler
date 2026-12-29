import { useMemo } from 'react';
import type { Candles, Result } from '../engine/types';
import { fmtBig, fmtDate, fmtMoney, fmtShare } from '../lib/format';
import { AXIS, type View } from './PriceChart';
import { ticks, useCanvas } from './useCanvas';

const FOOT = 22;
const DROP = 64;

interface Props {
  candles: Candles;
  result: Result;
  cash: number;
  view: View;
  bar: number | null;
  withClock: boolean;
  onBar(bar: number | null): void;
  onPick(bar: number): void;
}

/** The account over the whole test, with the part that the price chart shows marked. */
export function AccountChart({ candles, result, cash, view, bar, withClock, onBar, onPick }: Props) {
  const { equity, hold } = result;
  const n = equity.length;
  const { drops, low, high, worst } = useMemo(() => {
    let peak = cash;
    let bottom = cash;
    let top = cash;
    const falls = equity.map((v, i) => {
      peak = Math.max(peak, v);
      bottom = Math.min(bottom, v, hold[i]!);
      top = Math.max(top, v, hold[i]!);
      return 1 - v / peak;
    });
    return { drops: falls, low: bottom, high: top, worst: result.stats.maxDrawdown };
  }, [equity, hold, cash, result]);

  const { ref, width } = useCanvas((ctx, w, h, colors) => {
    const plot = w - AXIS;
    const main = h - FOOT - DROP;
    const x = (i: number) => ((i + 0.5) / n) * plot;
    const y = (v: number) => 8 + ((high - v) / (high - low || 1)) * (main - 16);
    const yDrop = (d: number) => main + 6 + (d / (worst || 1)) * (DROP - 12);

    ctx.fillStyle = colors.panel;
    ctx.fillRect((view.start / n) * plot, 0, (view.count / n) * plot, h - FOOT);
    ctx.strokeStyle = colors.line;
    ctx.fillStyle = colors.muted;
    for (const tick of ticks(low, high, main / 45)) {
      const at = Math.round(y(tick)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(0, at);
      ctx.lineTo(plot, at);
      ctx.stroke();
      ctx.fillText(fmtBig(tick), plot + 8, at);
    }

    const path = (values: Float64Array) => {
      ctx.beginPath();
      for (let i = 0; i < n; i++) ctx.lineTo(x(i), y(values[i]!));
      ctx.stroke();
    };
    ctx.strokeStyle = colors.edge;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 3]);
    path(hold);
    ctx.setLineDash([]);
    ctx.strokeStyle = colors.ink;
    ctx.lineWidth = 2;
    path(equity);

    ctx.fillStyle = colors['loss-soft'];
    ctx.strokeStyle = colors.loss;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x(0), yDrop(0));
    for (let i = 0; i < n; i++) ctx.lineTo(x(i), yDrop(drops[i]!));
    ctx.lineTo(x(n - 1), yDrop(0));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = colors.muted;
    if (worst > 0) ctx.fillText(`\u2212${fmtShare(worst)}`, plot + 8, yDrop(worst));

    ctx.textAlign = 'center';
    const labels = Math.max(1, Math.floor(plot / 130));
    for (let k = 0; k < labels; k++) {
      const i = Math.floor(((k + 0.5) / labels) * n);
      ctx.fillText(fmtDate(candles.time[i]!, false), x(i), h - FOOT / 2);
    }
    ctx.textAlign = 'left';
    if (bar !== null) {
      ctx.strokeStyle = colors.edge;
      ctx.beginPath();
      ctx.moveTo(Math.round(x(bar)) + 0.5, 0);
      ctx.lineTo(Math.round(x(bar)) + 0.5, h - FOOT);
      ctx.stroke();
    }
  });

  const read = bar ?? n - 1;
  const barAt = (clientX: number) => Math.min(n - 1, Math.max(0, Math.floor(((clientX - ref.current!.getBoundingClientRect().left) / Math.max(1, width - AXIS)) * n)));
  return (
    <div>
      <dl className="flex min-h-9 flex-wrap items-center gap-x-4 gap-y-0.5 text-sm tabular-nums">
        <div className="font-medium">{fmtDate(candles.time[read]!, withClock)}</div>
        <div className="flex items-center gap-1.5"><span className="h-0.5 w-4 bg-ink" /><dt className="text-muted">Strategy</dt><dd>{fmtMoney(equity[read]!)}</dd></div>
        <div className="flex items-center gap-1.5"><span className="w-4 border-t-2 border-dashed border-edge" /><dt className="text-muted">Buy and hold</dt><dd>{fmtMoney(hold[read]!)}</dd></div>
        <div className="flex items-center gap-1.5"><span className="h-2.5 w-4 border-t border-loss bg-loss-soft" /><dt className="text-muted">Below its high by</dt><dd>{fmtShare(drops[read]!)}</dd></div>
      </dl>
      <canvas
        ref={ref} className="block h-60 w-full cursor-pointer" role="img"
        aria-label={`Account from ${fmtMoney(cash)} to ${fmtMoney(equity[n - 1]!)}. Buy and hold ends at ${fmtMoney(hold[n - 1]!)}.`}
        onPointerMove={(e) => onBar(barAt(e.clientX))}
        onPointerLeave={() => onBar(null)}
        onClick={(e) => onPick(barAt(e.clientX))}
      />
    </div>
  );
}
