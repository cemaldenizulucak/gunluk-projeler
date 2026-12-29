import { useState } from 'react';
import { PRESETS } from '../data/presets';
import { LIMITS, toHash } from '../state/schema';
import { useApp } from '../state/store';
import type { Setup } from '../engine/types';
import { Icon } from './Icon';
import { NumberField } from './NumberField';
import { RuleEditor } from './RuleEditor';

type NumberKey = 'cash' | 'size' | 'fee' | 'slippage';

function Limit({ which, label, initial }: { which: 'stop' | 'target'; label: string; initial: number }) {
  const value = useApp((s) => s.setup[which]);
  const edit = useApp((s) => s.edit);
  return (
    <div className="flex h-9 items-center justify-between gap-2 text-sm">
      <label className="flex h-full cursor-pointer items-center gap-2">
        <input type="checkbox" className="size-4 accent-ink" checked={value !== null} onChange={(e) => edit((s) => { s[which] = e.target.checked ? initial : null; })} />
        {label}
      </label>
      {value !== null && <span className="flex items-center gap-1.5"><NumberField label={`${label}, percent`} value={value} {...LIMITS[which]} step={0.5} onCommit={(v) => edit((s) => { s[which] = v; })} />%</span>}
    </div>
  );
}

function Amount({ which, label, unit, step }: { which: NumberKey; label: string; unit?: string; step: number }) {
  const value = useApp((s) => s.setup[which]);
  const edit = useApp((s) => s.edit);
  return (
    <div className="flex h-9 items-center justify-between gap-2 text-sm">
      {label}
      <span className="flex items-center gap-1.5">
        <NumberField label={label} className={unit ? 'w-16' : 'w-28'} value={value} {...LIMITS[which]} step={step} onCommit={(v) => edit((s) => { s[which] = v; })} />{unit}
      </span>
    </div>
  );
}

function ShareButton() {
  const setup = useApp((s) => s.setup);
  const source = useApp((s) => s.source);
  const [link, setLink] = useState<{ url: string; copied: boolean } | null>(null);
  return (
    <>
      <button className="btn" onClick={async () => {
        const url = location.origin + location.pathname + toHash({ setup, source });
        const copied = await navigator.clipboard?.writeText(url).then(() => true, () => false);
        setLink({ url, copied: copied ?? false });
      }}>Copy link</button>
      <p role="status" className="basis-full text-sm text-muted empty:hidden">{link && (link.copied ? 'Link copied. It opens this strategy on the same prices.' : 'Copying was blocked. Copy the link here:')}</p>
      {link && !link.copied && <input className="field basis-full" readOnly aria-label="Link" value={link.url} onFocus={(e) => e.target.select()} />}
    </>
  );
}

export function RulesPanel() {
  const setup = useApp((s) => s.setup);
  const canUndo = useApp((s) => s.past.length > 0);
  const edit = useApp((s) => s.edit);
  const replace = useApp((s) => s.replace);
  const undo = useApp((s) => s.undo);
  const rules = ({ direction, entry, exit, stop, target }: Setup) => JSON.stringify([direction, entry, exit, stop, target]);
  const preset = PRESETS.findIndex((p) => rules(p.setup) === rules(setup));

  return (
    <div className="space-y-6 p-4">
      <div className="flex flex-wrap gap-2">
        <select
          className="field flex-1" aria-label="Strategy" value={preset}
          // The account settings are the user's own and stay as they are.
          onChange={(e) => {
            const { cash, size, fee, slippage } = setup;
            replace({ ...structuredClone(PRESETS[Number(e.target.value)]!.setup), cash, size, fee, slippage });
          }}
        >
          {preset < 0 && <option value={-1}>My rules</option>}
          {PRESETS.map((p, i) => <option key={p.name} value={i}>{p.name}</option>)}
        </select>
        <button className="btn btn-icon" aria-label="Undo" title="Undo" disabled={!canUndo} onClick={undo}><Icon name="undo" /></button>
        <ShareButton />
      </div>

      <div>
        <div className="segments" role="group" aria-label="Direction">
          <button className="flex-1" aria-pressed={setup.direction === 'long'} onClick={() => edit((s) => { s.direction = 'long'; })}>Long: buy first</button>
          <button className="flex-1" aria-pressed={setup.direction === 'short'} onClick={() => edit((s) => { s.direction = 'short'; })}>Short: sell first</button>
        </div>
      </div>

      <RuleEditor which="entry" title="Open a trade when" />
      <RuleEditor which="exit" title="Close it when" />

      <section aria-label="Limits">
        <h2 className="mb-1">Or at a set distance from the entry</h2>
        <Limit which="stop" label="Stop loss" initial={5} />
        <Limit which="target" label="Take profit" initial={10} />
      </section>

      <section aria-label="Account and costs">
        <h2 className="mb-1">Account and costs</h2>
        <Amount which="cash" label="Starting money" step={1000} />
        <Amount which="size" label="Share of account per trade" unit="%" step={5} />
        <Amount which="fee" label="Fee per order" unit="%" step={0.05} />
        <Amount which="slippage" label="Slippage per order" unit="%" step={0.05} />
      </section>
    </div>
  );
}
