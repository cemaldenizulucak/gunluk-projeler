import { useEffect, useRef, useState } from 'react';
import { runSweep } from '../engine/runner';
import { listParams, MAX_RUNS, MIN_TRADES, rank, score, splitAt, steps, suggestRange, withParams, type Axis, type Cell, type Metric, type Param } from '../engine/sweep';
import type { Candles, Setup } from '../engine/types';
import { fmtDate } from '../lib/format';
import { useApp } from '../state/store';
import { HeatMap, METRICS } from './HeatMap';
import { NumberField } from './NumberField';

interface Range { from: number; to: number; step: number }
interface Run { candles: Candles; setup: Setup; x: Axis; y: Axis | null; cells: Cell[]; state: 'running' | 'done' | 'stopped' | 'failed' }

function AxisFields({ name, params, param, range, optional, onParam, onRange }: {
  name: string; params: Param[]; param: Param | null; range: Range | null; optional?: boolean;
  onParam(id: string): void; onRange(range: Range): void;
}) {
  return (
    <fieldset className="flex flex-wrap items-center gap-2 text-sm">
      <legend className="sr-only">{name}</legend>
      <select className="field w-full sm:w-72" aria-label={name} value={param?.id ?? ''} onChange={(e) => onParam(e.target.value)}>
        {optional && <option value="">Nothing else</option>}
        {params.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
      </select>
      {param && range && (['from', 'to', 'step'] as const).map((k) => (
        <label key={k} className="flex items-center gap-1.5">
          {k === 'step' ? 'in steps of' : k}
          <NumberField
            label={`${name}, ${k}`} value={range[k]} whole={param.whole} step={param.whole ? 1 : 0.5}
            min={k === 'step' ? (param.whole ? 1 : 0.01) : param.min} max={param.max}
            onCommit={(v) => onRange({ ...range, [k]: v })}
          />
        </label>
      ))}
    </fieldset>
  );
}

const settings = (run: Run, cell: Cell) =>
  [`${run.x.param.label}: ${cell.x}`, run.y && cell.y !== null && `${run.y.param.label}: ${cell.y}`].filter(Boolean).join(', ');

export function TunePage() {
  const setup = useApp((s) => s.setup);
  const candles = useApp((s) => s.candles);
  const replace = useApp((s) => s.replace);
  const params = listParams(setup);

  const [picked, setPicked] = useState<{ x?: string; y?: string }>({});
  const [ranges, setRanges] = useState<Record<string, Range>>({});
  const [metric, setMetric] = useState<Metric>('totalReturn');
  const [run, setRun] = useState<Run | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [applied, setApplied] = useState<Setup | null>(null);
  const stop = useRef<() => void>(undefined);
  useEffect(() => () => stop.current?.(), []);

  const xParam = params.find((p) => p.id === picked.x) ?? params[0] ?? null;
  const others = params.filter((p) => p !== xParam);
  const yParam = picked.y === '' ? null : (others.find((p) => p.id === picked.y) ?? others[0] ?? null);
  const rangeOf = (p: Param): Range => ranges[p.id] ?? suggestRange(p);
  const axis = (p: Param): Axis => { const r = rangeOf(p); return { param: p, values: steps(r.from, r.to, r.step) }; };
  const x = xParam && axis(xParam);
  const y = yParam && axis(yParam);
  const count = (x?.values.length ?? 0) * (y ? y.values.length : 1);

  if (!xParam || !x) {
    return <p className="p-6 text-sm text-muted">These rules have no number to try out. Add a rule with an average or another line that has a length, or set a stop loss.</p>;
  }

  const begin = () => {
    stop.current?.();
    setSelected(null);
    setApplied(null);
    setRun({ candles, setup, x, y, cells: [], state: 'running' });
    stop.current = runSweep(
      { candles, setup, x, y },
      (cells, done) => setRun((r) => r && { ...r, cells: [...r.cells, ...cells], state: done ? 'done' : 'running' }),
      () => setRun((r) => r && { ...r, state: 'failed' }),
    );
  };

  const split = run && splitAt(run.candles.time.length);
  const stale = run && (run.candles !== candles || (run.setup !== setup && applied !== setup));
  const ranking = run && run.cells.length > 0 ? rank(run.cells, metric) : null;
  const winner = run?.state === 'running' ? undefined : ranking?.best[0];
  const shownIndex = selected ?? (winner && run ? run.cells.indexOf(winner) : null);
  const shown = shownIndex === null ? undefined : run?.cells[shownIndex];
  const scale = run ? Math.max(0, ...run.cells.flatMap((c) => [c.first, c.last].map((s) => Math.abs(score(s, metric))).filter(Number.isFinite))) : 0;
  const { format, label: metricLabel } = METRICS[metric];
  const later = winner && ranking!.placeLater(winner);

  return (
    <div className="space-y-6 p-4 lg:p-6">
      <section aria-label="What to try" className="space-y-2">
        <h2>Try a range of settings</h2>
        <p className="max-w-[70ch] pb-1 text-sm text-muted">Settings that did best in the past often did so by luck. So the best one is chosen on the first 70% of the prices and then checked on the last 30%.</p>
        <AxisFields name="First setting" params={params} param={xParam} range={rangeOf(xParam)}
          onParam={(id) => setPicked({ ...picked, x: id })} onRange={(r) => setRanges({ ...ranges, [xParam.id]: r })} />
        <AxisFields name="Second setting" params={others} param={yParam} range={yParam && rangeOf(yParam)} optional
          onParam={(id) => setPicked({ x: xParam.id, y: id })} onRange={(r) => yParam && setRanges({ ...ranges, [yParam.id]: r })} />
        <div className="flex flex-wrap items-center gap-3 pt-1">
          {run?.state === 'running'
            ? <button className="btn" onClick={() => { stop.current?.(); setRun({ ...run, state: 'stopped' }); }}>Stop</button>
            : <button className="btn btn-main" disabled={count === 0 || count > MAX_RUNS} onClick={begin}>Test {Math.min(count, MAX_RUNS + 1) > MAX_RUNS ? `over ${MAX_RUNS}` : count} {count === 1 ? 'setting' : 'settings'}</button>}
          <p role="status" className="text-sm text-muted">
            {run?.state === 'running' ? `${run.cells.length} of ${run.x.values.length * (run.y?.values.length ?? 1)} done`
              : count === 0 ? '“From” has to be below “to”.'
              : count > MAX_RUNS ? `The limit is ${MAX_RUNS}. Use larger steps or a smaller range.`
              : run?.state === 'failed' ? 'The calculation stopped with an error. Try again.' : ''}
          </p>
        </div>
      </section>

      {run && run.cells.length > 0 && (
        <>
          <section aria-label="Findings" className="border-t border-line pt-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-[62ch]">
                {winner ? (
                  <>
                    <p className="text-lg font-semibold">{settings(run, winner)}</p>
                    <p className="mt-1">
                      Best {metricLabel.toLowerCase()} on the first 70%: {format(winner.first)}. On the last 30% it had {format(winner.last)}
                      {run.cells.length > 1 && <>, place {later} of {run.cells.length}</>}.
                      {run.cells.length > 9 && later! > run.cells.length / 2 && ' More than half of the other settings did better there, a sign that the first result owed much to luck.'}
                    </p>
                  </>
                ) : run.state !== 'running' && <p>No setting made at least {MIN_TRADES} trades on the first 70%, which is too few to choose by.</p>}
                {stale && <p className="mt-2 text-sm text-loss">The rules or prices have changed since this test. Run it again to update it.</p>}
              </div>
              <div className="segments" role="group" aria-label="Compare by">
                {(Object.keys(METRICS) as Metric[]).map((m) => <button key={m} aria-pressed={m === metric} onClick={() => setMetric(m)}>{METRICS[m].label}</button>)}
              </div>
            </div>
          </section>

          <section aria-label="All settings">
            <p className="mb-3 text-sm text-muted">
              Across: {run.x.param.label}.{run.y && ` Down: ${run.y.param.label}.`} {metric === 'maxDrawdown' ? 'Darker orange is a larger drop.' : 'Blue is above zero, orange is below.'}{run.x.values.length <= 12 && metric !== 'sharpe' && ' Numbers are percent.'}
            </p>
            <div className="grid gap-6 xl:grid-cols-2">
              {(['first', 'last'] as const).map((part) => (
                <HeatMap
                  key={part} part={part} cells={run.cells} x={run.x} y={run.y} metric={metric} scale={scale} selected={shownIndex} onSelect={setSelected}
                  title={part === 'first' ? `First 70%, to ${fmtDate(run.candles.time[split! - 1]!, false)}` : `Last 30%, from ${fmtDate(run.candles.time[split!]!, false)}`}
                />
              ))}
            </div>
            {shown && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 bg-panel p-3 text-sm" aria-live="polite">
                <p><span className="font-medium">{settings(run, shown)}</span><br />
                  First 70%: {format(shown.first)}, {shown.first.trades} trades. Last 30%: {format(shown.last)}, {shown.last.trades} trades.</p>
                <button className="btn" disabled={!!stale} onClick={() => {
                  const next = withParams(run.setup, [[run.x.param, shown.x], ...(run.y && shown.y !== null ? [[run.y.param, shown.y] as [Param, number]] : [])]);
                  replace(next);
                  setApplied(next);
                }}>Use this setting</button>
              </div>
            )}
          </section>

          {ranking!.best.length > 0 && (
            <section aria-label="Best settings">
              <h2 className="mb-1">Best on the first 70%, and what came after</h2>
              <div className="overflow-x-auto">
                <table className="table">
                  <thead>
                    <tr>
                      <th className="start">{run.x.param.label}</th>{run.y && <th className="start">{run.y.param.label}</th>}
                      <th>First 70%</th><th>Trades</th><th>Last 30%</th><th>Trades</th><th>Place in last 30%</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ranking!.best.slice(0, 10).map((c) => (
                      <tr key={`${c.x}/${c.y}`}>
                        <td className="start">{c.x}</td>{run.y && <td className="start">{c.y}</td>}
                        <td>{format(c.first)}</td><td>{c.first.trades}</td><td>{format(c.last)}</td><td>{c.last.trades}</td><td>{ranking!.placeLater(c)} of {run.cells.length}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
