import { useMemo, useState } from 'react';
import { backtest } from '../engine/backtest';
import { indicatorCache } from '../engine/indicators';
import type { Stats } from '../engine/types';
import { fmtChange, fmtMoney, fmtShare } from '../lib/format';
import { useApp } from '../state/store';
import { AccountChart } from './AccountChart';
import { fitView, PriceChart, type View } from './PriceChart';
import { TradeTable } from './TradeTable';

function Figures({ stats }: { stats: Stats }) {
  const ahead = stats.totalReturn - stats.holdReturn;
  const points = `${Math.abs(ahead * 100).toLocaleString('en', { maximumFractionDigits: 1 })} points`;
  const small: [string, string, string?][] = [
    ['Largest drop', fmtShare(stats.maxDrawdown), 'Largest fall of the account from an earlier high, at bar closes'],
    ['Trades', stats.trades.toLocaleString('en')],
    ['Winners', stats.winRate === null ? '–' : fmtShare(stats.winRate)],
    ['Profit factor', stats.profitFactor === null ? '–' : stats.profitFactor === Infinity ? 'No losses' : stats.profitFactor.toFixed(2), 'Money won divided by money lost'],
    ['Per year', stats.yearlyReturn === null ? '–' : fmtChange(stats.yearlyReturn), 'Compound yearly return. Shown for tests of 90 days or more'],
    ['Sharpe ratio', stats.sharpe === null ? '–' : stats.sharpe.toFixed(2).replace('-', '−'), 'Average return divided by how much returns vary, per year'],
    ['In the market', fmtShare(stats.exposure), 'Share of bars with an open trade'],
    ['Costs paid', fmtMoney(stats.costs), 'Fees and slippage of all trades'],
  ];
  return (
    <section aria-label="Figures" className="flex flex-wrap items-end gap-x-10 gap-y-4">
      <div>
        <p className="text-4xl font-semibold tabular-nums">{fmtChange(stats.totalReturn)}</p>
        <p className="mt-1 text-sm text-muted">
          {stats.trades === 0 ? 'No trades' : Math.abs(ahead) < 0.0005 ? 'Same as buy and hold' : `${points} ${ahead > 0 ? 'ahead of' : 'behind'} buy and hold (${fmtChange(stats.holdReturn)})`}
        </p>
      </div>
      <dl className="grid flex-1 grid-cols-2 gap-x-8 gap-y-3 sm:grid-cols-4">
        {small.map(([label, value, title]) => (
          <div key={label} title={title}><dt className="text-sm whitespace-nowrap text-muted">{label}</dt><dd className="font-medium tabular-nums">{value}</dd></div>
        ))}
      </dl>
    </section>
  );
}

const lastBars = (total: number): View => fitView({ start: total, count: window.innerWidth < 640 ? 60 : 180 }, total);

export function ResultPage() {
  const setup = useApp((s) => s.setup);
  const candles = useApp((s) => s.candles);
  const line = useMemo(() => indicatorCache(candles), [candles]);
  const result = useMemo(() => backtest(candles, setup, undefined, line), [candles, setup, line]);
  const total = candles.time.length;
  const withClock = useMemo(() => candles.time.some((t) => t % 86_400_000 !== 0), [candles]);

  const [view, setView] = useState(() => lastBars(total));
  const [bar, setBar] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  // Other prices or rules make the old position in the chart, and the old trade number, meaningless.
  const [seen, setSeen] = useState({ candles, setup });
  if (seen.candles !== candles || seen.setup !== setup) {
    setSeen({ candles, setup });
    setSelected(null);
    if (seen.candles !== candles) {
      setView(lastBars(total));
      setBar(null);
    }
  }
  const safeBar = bar !== null && bar < total ? bar : null;

  const showTrade = (index: number) => {
    const t = result.trades[index]!;
    const length = t.exitBar - t.entryBar + 1;
    const count = Math.max(80, length * 1.6);
    setView(fitView({ count, start: t.entryBar + length / 2 - count / 2 }, total));
    setSelected(index);
    document.getElementById('price')?.scrollIntoView({ block: 'nearest' });
  };

  return (
    <div className="space-y-8 p-4 lg:p-6">
      <Figures stats={result.stats} />
      <section id="price" aria-label="Prices and trades" className="scroll-mt-4">
        <PriceChart {...{ candles, result, setup, line, view, selected, withClock }} bar={safeBar} onView={setView} onBar={setBar} />
      </section>
      <section aria-label="Account">
        <AccountChart {...{ candles, result, view, withClock }} cash={setup.cash} bar={safeBar} onBar={setBar} onPick={(at) => setView(fitView({ ...view, start: at - view.count / 2 }, total))} />
      </section>
      <TradeTable {...{ candles, result, withClock, selected }} direction={setup.direction} onSelect={showTrade} />
    </div>
  );
}
