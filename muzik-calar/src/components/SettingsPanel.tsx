import { PALETTES } from '../lib/palettes';
import { useSettings } from '../store/settings';

export function SettingsPanel() {
  const s = useSettings();
  return (
    <section aria-labelledby="look-title" className="card flex flex-col gap-4">
      <div className="flex items-baseline justify-between">
        <h2 id="look-title" className="label !mb-0">
          Look &amp; feel
        </h2>
        <button type="button" className="text-xs text-slate-500 hover:text-violet-600 hover:underline dark:text-slate-400" onClick={s.reset}>
          Reset
        </button>
      </div>

      <fieldset>
        <legend className="label">Colours</legend>
        <div className="flex flex-wrap gap-2">
          {PALETTES.map((p) => (
            <label key={p.id} className="chip flex items-center gap-2">
              <input type="radio" name="palette" className="sr-only" checked={s.palette === p.id} onChange={() => s.set({ palette: p.id })} />
              <span className="h-3 w-8 rounded-full" style={{ background: `linear-gradient(90deg, ${p.stops.join(', ')})` }} aria-hidden="true" />
              {p.name}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="label">Bars</legend>
        <div className="flex gap-2">
          {([32, 64, 96] as const).map((n) => (
            <label key={n} className="chip">
              <input type="radio" name="bars" className="sr-only" checked={s.bars === n} onChange={() => s.set({ bars: n })} />
              {n}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        <label className="block">
          <span className="label flex justify-between">
            Sensitivity <span className="tabular normal-case">{s.sensitivity.toFixed(2)}×</span>
          </span>
          <input type="range" min={0.5} max={2} step={0.05} value={s.sensitivity} onChange={(e) => s.set({ sensitivity: Number(e.target.value) })} />
        </label>
        <label className="block">
          <span className="label flex justify-between">
            Smoothing <span className="tabular normal-case">{Math.round(s.smoothing * 100)}%</span>
          </span>
          <input type="range" min={0} max={0.95} step={0.05} value={s.smoothing} onChange={(e) => s.set({ smoothing: Number(e.target.value) })} />
        </label>
      </div>

      <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
        <label className="flex items-center gap-2">
          <input type="checkbox" className="size-4 accent-violet-600" checked={s.mirror} onChange={(e) => s.set({ mirror: e.target.checked })} />
          Mirror
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" className="size-4 accent-violet-600" checked={s.peaks} onChange={(e) => s.set({ peaks: e.target.checked })} />
          Peak caps
        </label>
      </div>
    </section>
  );
}
