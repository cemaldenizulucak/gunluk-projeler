import { KINDS, makeOperand, operandKey } from '../engine/indicators';
import { OP_LABEL } from '../engine/sweep';
import type { Kind, Op, Operand, Rule, RuleSet } from '../engine/types';
import { useApp } from '../state/store';
import { Icon } from './Icon';
import { NumberField } from './NumberField';

const GROUPS: [string, Kind[]][] = [
  ['Price', ['close', 'open', 'high', 'low']],
  ['Price lines', ['sma', 'ema', 'highest', 'lowest', 'bbUpper', 'bbLower']],
  ['Momentum', ['rsi', 'macd', 'macdSignal']],
  ['Volatility and volume', ['atr', 'volume', 'volumeSma']],
  ['Fixed', ['number']],
];
const MAX_RULES = 6;

/** What a new left side is compared with, when the old right side is on another scale. */
function partner(kind: Kind): Operand {
  switch (KINDS[kind].pane) {
    case 'rsi': return { kind: 'number', args: [50] };
    case 'macd': return makeOperand(kind === 'macd' ? 'macdSignal' : 'macd');
    case 'volume': return makeOperand(kind === 'volume' ? 'volumeSma' : 'volume');
    case 'atr': return { kind: 'number', args: [1] };
    default: return { kind: 'sma', args: [50] };
  }
}

function OperandFields({ name, value, options, onChange }: { name: string; value: Operand; options: Kind[]; onChange(o: Operand): void }) {
  return (
    <div className="flex gap-1.5">
      <select className="field flex-1" aria-label={name} value={value.kind} onChange={(e) => onChange(makeOperand(e.target.value as Kind))}>
        {GROUPS.map(([label, kinds]) => {
          const shown = kinds.filter((k) => options.includes(k) || k === value.kind);
          return shown.length > 0 && (
            <optgroup key={label} label={label}>
              {shown.map((k) => <option key={k} value={k}>{KINDS[k].label}</option>)}
            </optgroup>
          );
        })}
      </select>
      {KINDS[value.kind].args.map((arg, i) => (
        <NumberField
          key={arg.name}
          label={`${name}: ${arg.name.toLowerCase()}`}
          className={value.kind === 'number' ? 'w-24' : KINDS[value.kind].args.length === 3 ? 'w-10' : 'w-14'}
          value={value.args[i]!} min={arg.min} max={arg.max} whole={arg.whole} step={value.kind === 'number' ? 1 : undefined}
          onCommit={(v) => onChange({ ...value, args: value.args.with(i, v) })}
        />
      ))}
    </div>
  );
}

const ALL = Object.keys(KINDS) as Kind[];

export function RuleEditor({ which, title }: { which: 'entry' | 'exit'; title: string }) {
  const set = useApp((s) => s.setup[which]);
  const edit = useApp((s) => s.edit);
  const change = (action: (set: RuleSet) => void) => edit((draft) => action(draft[which]));
  const changeRule = (index: number, part: Partial<Rule>) => change((s) => Object.assign(s.rules[index]!, part));

  return (
    <section aria-label={title}>
      <div className="flex min-h-9 items-center justify-between gap-2">
        <h2>{title}</h2>
        {set.rules.length > 1 && (
          <select className="field" aria-label={`${title}: how rules combine`} value={set.match} onChange={(e) => change((s) => { s.match = e.target.value as RuleSet['match']; })}>
            <option value="all">all are true</option>
            <option value="any">any is true</option>
          </select>
        )}
      </div>
      <ol className="mt-2 space-y-3">
        {set.rules.map((rule, i) => {
          const name = `${which === 'entry' ? 'Entry' : 'Exit'} rule ${i + 1}`;
          const pane = KINDS[rule.left.kind].pane;
          return (
            <li key={i} className="space-y-1.5 border-l-2 border-ink pl-3">
              <OperandFields
                name={`${name}, first value`} value={rule.left} options={ALL.filter((k) => k !== 'number')}
                onChange={(left) => {
                  const fits = KINDS[left.kind].pane === pane && operandKey(left) !== operandKey(rule.right);
                  changeRule(i, fits || left.kind === rule.left.kind ? { left } : { left, right: partner(left.kind) });
                }}
              />
              <div className="flex gap-1.5">
                <select className="field flex-1" aria-label={`${name}, comparison`} value={rule.op} onChange={(e) => changeRule(i, { op: e.target.value as Op })}>
                  {Object.entries(OP_LABEL).map(([op, label]) => <option key={op} value={op}>{label}</option>)}
                </select>
                <button className="btn btn-quiet btn-icon" aria-label={`Remove ${name.toLowerCase()}`} title="Remove" onClick={() => change((s) => s.rules.splice(i, 1))}>
                  <Icon name="close" />
                </button>
              </div>
              <OperandFields
                name={`${name}, second value`} value={rule.right} options={ALL.filter((k) => k === 'number' || KINDS[k].pane === pane)}
                onChange={(right) => changeRule(i, { right })}
              />
            </li>
          );
        })}
      </ol>
      {set.rules.length < MAX_RULES && (
        <button className="btn mt-3" onClick={() => change((s) => s.rules.push({ left: makeOperand('close'), op: which === 'entry' ? 'above' : 'below', right: makeOperand('sma') }))}>
          <Icon name="plus" />Add rule
        </button>
      )}
    </section>
  );
}
