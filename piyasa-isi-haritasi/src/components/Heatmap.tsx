import { useRef, useState, type KeyboardEvent } from 'react';
import { changeOf, colorFor, matchesQuery, neighbor, sizeOf, type Direction } from '../lib/market';
import { formatCompact, formatPct, formatPrice } from '../lib/format';
import type { Currency, Period, SizeMetric, Tile } from '../lib/types';

interface Props {
  tiles: Tile[];
  period: Period;
  metric: SizeMetric;
  currency: Currency;
  query: string;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

const KEY_DIR: Record<string, Direction> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };

export function Heatmap({ tiles, period, metric, currency, query, selectedId, onSelect }: Props) {
  // Roving tabindex: only one tile is in the tab order, arrows move between tiles.
  const [activeId, setActiveId] = useState<string | null>(null);
  const refs = useRef(new Map<string, HTMLButtonElement>());
  const activeIdx = Math.max(0, tiles.findIndex((t) => t.coin.id === (activeId ?? selectedId)));

  const focusTile = (idx: number) => {
    const t = tiles[idx];
    if (!t) return;
    setActiveId(t.coin.id);
    refs.current.get(t.coin.id)?.focus();
  };

  const onKeyDown = (e: KeyboardEvent, idx: number) => {
    const dir = KEY_DIR[e.key];
    if (dir) {
      e.preventDefault();
      focusTile(neighbor(tiles, idx, dir));
    } else if (e.key === 'Home') {
      e.preventDefault();
      focusTile(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      focusTile(tiles.length - 1);
    }
  };

  const metricLabel = metric === 'volume' ? '24h volume' : 'market cap';

  return (
    <div role="group" aria-label={`Heatmap of ${tiles.length} coins, sized by ${metricLabel}, coloured by ${period} change`} className="relative h-full w-full">
      {tiles.map((t, idx) => {
        const { coin } = t;
        const w = t.x1 - t.x0;
        const h = t.y1 - t.y0;
        const change = changeOf(coin, period);
        const match = matchesQuery(coin, query);
        const selected = coin.id === selectedId;
        const font = Math.max(10, Math.min(34, Math.min(w / 3.6, h / 2.8)));
        const showSymbol = w >= 34 && h >= 22;
        const showChange = w >= 56 && h >= 44;
        const showPrice = w >= 96 && h >= 84;
        return (
          <button
            key={coin.id}
            ref={(el) => {
              if (el) refs.current.set(coin.id, el);
              else refs.current.delete(coin.id);
            }}
            type="button"
            tabIndex={idx === activeIdx ? 0 : -1}
            aria-pressed={selected}
            aria-label={`${coin.name} (${coin.symbol.toUpperCase()}), ${formatPct(change)} in ${period}, ${metricLabel} ${formatCompact(sizeOf(coin, metric), currency)}`}
            title={`${coin.name} · ${formatPct(change)}`}
            onClick={() => {
              setActiveId(coin.id);
              onSelect(coin.id);
            }}
            onFocus={() => setActiveId(coin.id)}
            onKeyDown={(e) => onKeyDown(e, idx)}
            className={`tile absolute flex flex-col items-center justify-center overflow-hidden rounded-[3px] text-white outline-none focus-visible:z-10 focus-visible:ring-4 focus-visible:ring-amber-300 ${
              selected ? 'z-10 ring-[3px] ring-white ring-offset-1 ring-offset-slate-900' : ''
            } ${match ? '' : 'opacity-20'}`}
            style={{ left: t.x0, top: t.y0, width: w, height: h, backgroundColor: colorFor(change, period) }}
          >
            {showSymbol && (
              <span className="font-bold leading-none tracking-tight drop-shadow-sm" style={{ fontSize: font }}>
                {coin.symbol.toUpperCase()}
              </span>
            )}
            {showChange && (
              <span className="tabular mt-1 leading-none font-medium opacity-95" style={{ fontSize: Math.max(10, font * 0.5) }}>
                {formatPct(change)}
              </span>
            )}
            {showPrice && (
              <span className="tabular mt-1 leading-none opacity-80" style={{ fontSize: Math.max(10, font * 0.38) }}>
                {formatPrice(coin.current_price, currency)}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
