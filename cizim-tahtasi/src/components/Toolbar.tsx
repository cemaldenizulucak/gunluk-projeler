import { COLORS, WIDTHS, type ColorToken, type StrokeWidth } from '../lib/shapes';
import { resolveColor, type Theme } from '../lib/render';
import { TOOLS, type Tool } from '../lib/tools';
import { RedoIcon, ToolIcon, UndoIcon } from './Icons';

interface Props {
  tool: Tool;
  onTool: (t: Tool) => void;
  color: ColorToken;
  onColor: (c: ColorToken) => void;
  width: StrokeWidth;
  onWidth: (w: StrokeWidth) => void;
  fill: boolean;
  onFill: (f: boolean) => void;
  theme: Theme;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
}

const WIDTH_LABEL: Record<StrokeWidth, string> = { 2: 'Thin', 4: 'Medium', 8: 'Thick' };

export function Toolbar(p: Props) {
  return (
    <div className="flex flex-wrap items-center gap-2 sm:gap-3" role="toolbar" aria-label="Drawing tools">
      <div className="flex rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
        {TOOLS.map((t) => (
          <button
            key={t.id}
            type="button"
            className="tool-btn"
            aria-pressed={p.tool === t.id}
            aria-label={t.label}
            title={`${t.label} (${t.key})`}
            onClick={() => p.onTool(t.id)}
          >
            <ToolIcon tool={t.id} />
          </button>
        ))}
      </div>

      <fieldset className="flex items-center gap-1">
        <legend className="sr-only">Colour</legend>
        {COLORS.map((c) => (
          <label key={c} className="swatch" title={c}>
            <input type="radio" name="color" className="sr-only" checked={p.color === c} onChange={() => p.onColor(c)} aria-label={c} />
            <span className="block size-4 rounded-full" style={{ background: resolveColor(c, p.theme) }} />
          </label>
        ))}
      </fieldset>

      <fieldset className="flex items-center gap-1">
        <legend className="sr-only">Stroke width</legend>
        {WIDTHS.map((w) => (
          <label key={w} className="swatch" title={WIDTH_LABEL[w]}>
            <input type="radio" name="width" className="sr-only" checked={p.width === w} onChange={() => p.onWidth(w)} aria-label={WIDTH_LABEL[w]} />
            <span className="block rounded-full bg-current" style={{ width: w + 4, height: w + 4 }} />
          </label>
        ))}
      </fieldset>

      <label className="flex cursor-pointer items-center gap-1.5 text-sm select-none">
        <input type="checkbox" className="accent-sky-600" checked={p.fill} onChange={(e) => p.onFill(e.target.checked)} />
        Fill
      </label>

      <div className="flex gap-1">
        <button type="button" className="icon-btn" onClick={p.onUndo} disabled={!p.canUndo} aria-label="Undo" title="Undo (Ctrl+Z)">
          <UndoIcon />
        </button>
        <button type="button" className="icon-btn" onClick={p.onRedo} disabled={!p.canRedo} aria-label="Redo" title="Redo (Ctrl+Shift+Z)">
          <RedoIcon />
        </button>
      </div>
    </div>
  );
}
