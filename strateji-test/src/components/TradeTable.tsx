import { useState } from 'react';
import { tradesCsv } from '../data/csv';
import type { Candles, Result } from '../engine/types';
import { download } from '../lib/browser';
import { fmtChange, fmtDate, fmtMoney, fmtPrice, fmtProfit, REASON } from '../lib/format';

const PAGE = 50;

interface Props {
  candles: Candles;
  result: Result;
  direction: string;
  withClock: boolean;
  selected: number | null;
  onSelect(index: number): void;
}

export function TradeTable({ candles, result, direction, withClock, selected, onSelect }: Props) {
  const { trades } = result;
  const [shown, setShown] = useState(PAGE);
  return (
    <section aria-label="Trades">
      <div className="mb-1 flex min-h-9 items-center justify-between">
        <h2>Trades</h2>
        {trades.length > 0 && <button className="btn" onClick={() => download('trades.csv', tradesCsv(candles, result, direction))}>Save as CSV</button>}
      </div>
      {trades.length === 0 ? (
        <p className="border-t border-line py-4 text-sm text-muted">The opening rules were never true on these prices, so there was no trade. Loosen a rule or remove one.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr><th className="start">Trade</th><th className="start">Opened</th><th>At price</th><th className="start">Closed</th><th>At price</th><th className="start">Why</th><th>Profit</th><th>Change</th><th>Costs</th></tr>
            </thead>
            <tbody>
              {trades.slice(0, shown).map((t, i) => (
                <tr key={i} className={i === selected ? 'bg-panel' : undefined}>
                  <td className="start"><button className="h-8 min-w-8 rounded text-left font-medium underline underline-offset-3" aria-label={`Show trade ${i + 1} on the chart`} aria-pressed={i === selected} onClick={() => onSelect(i)}>{i + 1}</button></td>
                  <td className="start">{fmtDate(candles.time[t.entryBar]!, withClock)}</td>
                  <td>{fmtPrice(t.entryPrice)}</td>
                  <td className="start">{fmtDate(candles.time[t.exitBar]!, withClock)}</td>
                  <td>{fmtPrice(t.exitPrice)}</td>
                  <td className="start">{REASON[t.reason]}</td>
                  <td className={`font-medium ${t.profit > 0 ? 'text-gain' : 'text-loss'}`}>{fmtProfit(t.profit)}</td>
                  <td>{fmtChange(t.profitShare)}</td>
                  <td>{fmtMoney(t.costs)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {trades.length > shown && <button className="btn mt-3" onClick={() => setShown(shown + PAGE * 4)}>Show more ({(trades.length - shown).toLocaleString('en')} left)</button>}
    </section>
  );
}
