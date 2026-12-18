import { contrastRatio, formatRatio, hexToOklchString, hexToRgbString, readableText, wcagLevel } from '../lib/color';
import { shadeScale } from '../lib/generate';
import { colorName } from '../lib/names';

interface Props {
  index: number;
  hex: string;
  onPick: (hex: string) => void;
  onCopy: (text: string) => void;
}

export function DetailPanel({ index, hex, onPick, onCopy }: Props) {
  const shades = shadeScale(hex);
  const rows: [string, string][] = [
    ['HEX', hex],
    ['RGB', hexToRgbString(hex)],
    ['OKLCH', hexToOklchString(hex)],
  ];
  return (
    <section className="card" aria-labelledby="detail-title">
      <h2 id="detail-title" className="mb-3 flex items-center gap-2 font-semibold">
        <span className="size-5 rounded border border-slate-300 dark:border-slate-600" style={{ backgroundColor: hex }} />
        Colour {index + 1}: {colorName(hex)}
      </h2>
      <dl className="mb-4 grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-1 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-xs font-semibold text-slate-500">{k}</dt>
            <dd className="truncate font-mono">{v}</dd>
            <dd>
              <button type="button" className="btn px-2 py-0.5 text-xs" onClick={() => onCopy(v)} aria-label={`Copy ${k} value`}>
                Copy
              </button>
            </dd>
          </div>
        ))}
      </dl>
      <div className="mb-4 grid grid-cols-2 gap-2 text-sm">
        {(['#ffffff', '#000000'] as const).map((bg) => {
          const r = contrastRatio(hex, bg);
          return (
            <div key={bg} className="rounded-lg p-2" style={{ backgroundColor: bg, color: hex }}>
              <span className="font-semibold">On {bg === '#ffffff' ? 'white' : 'black'}</span>
              <span className="block text-xs" style={{ color: readableText(bg) }}>
                {formatRatio(r)}:1 · {wcagLevel(r)}
              </span>
            </div>
          );
        })}
      </div>
      <h3 className="label">Shades (same hue, click to use)</h3>
      <div className="flex overflow-hidden rounded-lg" role="group" aria-label="Shades">
        {shades.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => onPick(s)}
            aria-label={`Use shade ${s}`}
            title={s}
            className="h-10 flex-1 focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none"
            style={{ backgroundColor: s }}
          />
        ))}
      </div>
    </section>
  );
}
