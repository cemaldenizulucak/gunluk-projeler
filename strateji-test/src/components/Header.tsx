import { useRef, useState } from 'react';
import { COUNTS, INTERVALS, SYMBOLS, type Market } from '../data/binance';
import { fmtDate } from '../lib/format';
import { useApp } from '../state/store';
import { Help } from './Help';
import { Icon, Logo } from './Icon';

function ThemeButton() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
  const label = dark ? 'Light theme' : 'Dark theme';
  return (
    <button className="btn btn-quiet btn-icon" aria-label={label} title={label} onClick={() => {
      document.documentElement.classList.toggle('dark', !dark);
      try { localStorage.setItem('barwise:theme', dark ? 'light' : 'dark'); } catch { /* Storage is blocked. The choice lasts until reload. */ }
      setDark(!dark);
    }}><Icon name={dark ? 'sun' : 'moon'} /></button>
  );
}

export function Header() {
  const shown = useApp((s) => s.source);
  const loading = useApp((s) => s.loading);
  const candles = useApp((s) => s.candles);
  const fileName = useApp((s) => s.fileName);
  const open = useApp((s) => s.open);
  const openFile = useApp((s) => s.openFile);
  const file = useRef<HTMLInputElement>(null);
  const help = useRef<HTMLDialogElement>(null);
  const [last, setLast] = useState<Market>({ symbol: 'BTC', interval: '1d', bars: 1000 });

  const source = loading ?? shown;
  const market = source.type === 'market' ? source : null;
  const pick = (part: Partial<Market>) => {
    const { symbol, interval, bars } = { ...(market ?? last), ...part };
    setLast({ symbol, interval, bars });
    void open({ type: 'market', symbol, interval, bars });
  };
  const count = candles.time.length;

  return (
    <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-panel px-4 py-2">
      <h1 className="flex items-center gap-2 text-lg font-semibold"><Logo />Barwise</h1>
      <div className="order-last flex w-full flex-wrap items-center gap-2 lg:order-none lg:w-auto lg:flex-1">
        <select
          className="field" aria-label="Prices" value={market?.symbol ?? source.type}
          onChange={(e) => {
            if (e.target.value === 'sample') void open({ type: 'sample' });
            else if (e.target.value === 'open') file.current!.click();
            else pick({ symbol: e.target.value });
          }}
        >
          <option value="sample">Sample (made-up prices)</option>
          <optgroup label="Live from Binance, in USDT">{SYMBOLS.map((s) => <option key={s} value={s}>{s}</option>)}</optgroup>
          {source.type === 'csv' && <option value="csv">{fileName ?? 'CSV file'}</option>}
          <option value="open">Open a CSV file…</option>
        </select>
        <input ref={file} type="file" accept=".csv,.txt,.tsv,text/csv" hidden aria-label="CSV file" onChange={(e) => {
          const chosen = e.target.files?.[0];
          e.target.value = '';
          if (chosen) void openFile(chosen);
        }} />
        {market && (
          <>
            <select className="field" aria-label="Bar length" value={market.interval} onChange={(e) => pick({ interval: e.target.value as Market['interval'] })}>
              {Object.entries(INTERVALS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
            <select className="field" aria-label="Number of bars" value={market.bars} onChange={(e) => pick({ bars: Number(e.target.value) })}>
              {COUNTS.map((c) => <option key={c} value={c}>{c.toLocaleString('en')} bars</option>)}
            </select>
          </>
        )}
        <p role="status" className="text-sm text-muted">
          {loading ? 'Loading prices…' : `${count.toLocaleString('en')} bars, ${fmtDate(candles.time[0]!, false)} to ${fmtDate(candles.time[count - 1]!, false)}`}
        </p>
      </div>
      <div className="ml-auto flex items-center">
        <button className="btn btn-quiet" onClick={() => help.current?.showModal()}>How it works</button>
        <ThemeButton />
      </div>
      <Help ref={help} />
    </header>
  );
}
