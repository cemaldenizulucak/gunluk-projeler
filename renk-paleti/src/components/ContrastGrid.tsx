import { useMemo, useState } from 'react';
import { contrastRatio, formatRatio, wcagLevel, type WcagLevel } from '../lib/color';
import { colorName } from '../lib/names';

const LEVEL_STYLE: Record<WcagLevel, string> = {
  AAA: 'bg-emerald-600 text-white',
  AA: 'bg-emerald-500 text-white',
  'AA Large': 'bg-amber-400 text-black',
  Fail: 'bg-slate-500/80 text-white',
};

interface Pair {
  fg: string;
  bg: string;
}

export function ContrastGrid({ colors }: { colors: string[] }) {
  const textColors = useMemo(() => [...colors, '#ffffff', '#000000'], [colors]);
  const [hideFailing, setHideFailing] = useState(false);
  const [pair, setPair] = useState<Pair | null>(null);

  const passing = useMemo(() => {
    let n = 0;
    for (const fg of textColors) for (const bg of colors) if (fg !== bg && contrastRatio(fg, bg) >= 4.5) n++;
    return n;
  }, [textColors, colors]);

  // Fall back to the best pair when the chosen one no longer exists (palette changed).
  const active = useMemo<Pair>(() => {
    if (pair && textColors.includes(pair.fg) && colors.includes(pair.bg)) return pair;
    let best: Pair = { fg: textColors[0]!, bg: colors[0]! };
    let bestR = 0;
    for (const fg of colors) {
      for (const bg of colors) {
        const r = contrastRatio(fg, bg);
        if (r > bestR) {
          bestR = r;
          best = { fg, bg };
        }
      }
    }
    return best;
  }, [pair, textColors, colors]);
  const activeRatio = contrastRatio(active.fg, active.bg);

  return (
    <section className="card" aria-labelledby="contrast-title">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="contrast-title" className="font-semibold">Contrast checker (WCAG 2.2)</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {passing} text/background pairs pass AA for body text (4.5:1).
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={hideFailing} onChange={(e) => setHideFailing(e.target.checked)} className="size-4 accent-indigo-600" />
          Hide failing pairs
        </label>
      </div>

      <div
        className="mb-4 rounded-lg border border-slate-200 p-4 dark:border-slate-700"
        style={{ backgroundColor: active.bg, color: active.fg }}
        data-testid="contrast-preview"
      >
        <p className="text-2xl font-bold">The quick brown fox</p>
        <p className="text-sm">
          Body text at 14px. {colorName(active.fg)} on {colorName(active.bg)} · {formatRatio(activeRatio)}:1 · {wcagLevel(activeRatio)}
        </p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-1 text-xs">
          <caption className="sr-only">Contrast ratio of each text colour (rows) on each background (columns)</caption>
          <thead>
            <tr>
              <th scope="col" className="p-1 text-left font-medium text-slate-500">Text ↓ / Bg →</th>
              {colors.map((bg, i) => (
                <th key={`${bg}-${i}`} scope="col" className="p-1">
                  <span className="mx-auto block h-3 w-full min-w-10 rounded" style={{ backgroundColor: bg }} />
                  <span className="mt-1 block font-mono font-normal text-slate-500">{bg}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {textColors.map((fg, r) => (
              <tr key={`${fg}-${r}`}>
                <th scope="row" className="p-1 text-left">
                  <span className="flex items-center gap-1.5 font-mono font-normal text-slate-500">
                    <span className="size-3 shrink-0 rounded border border-slate-300 dark:border-slate-600" style={{ backgroundColor: fg }} />
                    {fg}
                  </span>
                </th>
                {colors.map((bg, c) => {
                  if (fg === bg) return <td key={c} className="rounded bg-slate-100 dark:bg-slate-800" aria-label="Same colour" />;
                  const ratio = contrastRatio(fg, bg);
                  const level = wcagLevel(ratio);
                  if (hideFailing && ratio < 4.5) return <td key={c} />;
                  const isActive = active.fg === fg && active.bg === bg;
                  return (
                    <td key={c} className="p-0">
                      <button
                        type="button"
                        onClick={() => setPair({ fg, bg })}
                        aria-pressed={isActive}
                        aria-label={`${fg} text on ${bg}: ${formatRatio(ratio)} to 1, ${level}`}
                        className="flex w-full min-w-16 flex-col items-center gap-0.5 rounded-md p-1.5 ring-indigo-500 focus-visible:ring-2 focus-visible:outline-none aria-pressed:ring-2"
                        style={{ backgroundColor: bg, color: fg }}
                      >
                        <span className="text-sm font-bold">Aa</span>
                        <span className="tabular">{formatRatio(ratio)}</span>
                        <span className={`rounded px-1 text-[10px] font-semibold ${LEVEL_STYLE[level]}`}>{level}</span>
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
