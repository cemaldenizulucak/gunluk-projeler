import type { Variable } from '../lib/types';

interface Props {
  vars: Variable[];
  onChange: (vars: Variable[]) => void;
}

/** Saved variables, used as {{name}} anywhere in the request. Kept between visits. */
export function VariablesEditor({ vars, onChange }: Props) {
  const update = (i: number, patch: Partial<Variable>) => onChange(vars.map((v, j) => (j === i ? { ...v, ...patch } : v)));
  const names = vars.map((v) => v.key.trim());

  return (
    <div className="space-y-2">
      <p className="text-sm text-slate-600 dark:text-slate-400">
        Write <code className="rounded bg-slate-100 px-1 font-mono text-xs dark:bg-slate-800">{'{{name}}'}</code> in the URL, a header or
        the body. Variables are saved in this browser.
      </p>
      {vars.map((v, i) => {
        const duplicate = v.key.trim() !== '' && names.indexOf(v.key.trim()) !== i;
        return (
          <div key={i}>
            <div className="flex items-center gap-2">
              <input
                className="field font-mono"
                placeholder="name"
                aria-label={`Variable ${i + 1} name`}
                aria-invalid={duplicate ? 'true' : 'false'}
                value={v.key}
                spellCheck={false}
                onChange={(e) => update(i, { key: e.target.value.replace(/[^\w.-]/g, '') })}
              />
              <input
                className="field font-mono"
                placeholder="value"
                aria-label={`Variable ${i + 1} value`}
                value={v.value}
                spellCheck={false}
                onChange={(e) => update(i, { value: e.target.value })}
              />
              <button
                type="button"
                className="btn btn-ghost px-2"
                aria-label={`Remove variable ${i + 1}`}
                onClick={() => onChange(vars.filter((_, j) => j !== i))}
              >
                ✕
              </button>
            </div>
            {duplicate && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">This name is already used; the first one wins.</p>}
          </div>
        );
      })}
      <button type="button" className="btn btn-ghost -ml-2" onClick={() => onChange([...vars, { key: '', value: '' }])}>
        + Add variable
      </button>
    </div>
  );
}
