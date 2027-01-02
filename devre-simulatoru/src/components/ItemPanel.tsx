import { useState } from 'react';
import { partible } from '../editor/edit';
import { delayOf, findNode, halfOf, hasInputCount, inputPorts, isGate, KIND_NAMES, labelOf, LIMITS, outputPorts, type Circuit, type Design, type Kind, type Node, type Pin } from '../engine/circuit';
import { useLatch, useLatchStore } from '../state/context';
import { Icon } from './Icon';

const RULES: Record<Kind, string> = {
  and: 'On when all inputs are on.',
  or: 'On when at least one input is on.',
  not: 'On when its input is off.',
  nand: 'Off only when all inputs are on.',
  nor: 'On only when all inputs are off.',
  xor: 'On when an odd number of inputs is on.',
  xnor: 'On when an even number of inputs is on.',
  delay: 'Passes its input on, only later.',
  input: 'Click it to flip it. Inside a part it becomes an input pin.',
  clock: 'Turns on and off by itself. Inside a part it becomes an input pin.',
  output: 'Shows a signal. Inside a part it becomes an output pin.',
  digit: 'Reads four signals as one number from 0 to F.',
  part: 'A circuit of its own. Changes inside it apply to every copy.',
};

export function ItemPanel() {
  const store = useLatchStore();
  const design = useLatch((state) => state.design);
  const circuit = useLatch((state) => state.circuit());
  const selection = useLatch((state) => state.selection);
  const nodes = circuit.nodes.filter((node) => selection.nodes.has(node.id));
  const { remove, duplicate } = store.getState();
  if (nodes.length + selection.wires.size === 0) return <p className="p-4 text-muted lg:hidden">Select something in the circuit to change it here.</p>;
  const [node] = nodes;
  return (
    <div className="space-y-3 border-line p-4 lg:border-b">
      {nodes.length === 1 && node ? (
        <NodeSettings key={node.id} design={design} circuit={circuit} node={node} />
      ) : (
        <h2>{nodes.length > 0 ? `${nodes.length} items selected` : selection.wires.size === 1 ? 'Wire' : `${selection.wires.size} wires`}</h2>
      )}
      {nodes.length > 1 && <MakePart count={partible(circuit, selection.nodes).length} />}
      <div className="flex gap-2">
        {nodes.length > 0 && (
          <button type="button" className="btn" onClick={duplicate}>
            Duplicate
          </button>
        )}
        <button type="button" className="btn" onClick={remove}>
          Delete
        </button>
      </div>
    </div>
  );
}

function MakePart({ count }: { count: number }) {
  const store = useLatchStore();
  const [name, setName] = useState('');
  if (count === 0) return <p className="text-muted">Select some gates to turn them into a part.</p>;
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        store.getState().groupIntoPart(name);
      }}
    >
      <label htmlFor="part-name" className="font-medium">
        Turn {count === 1 ? 'this gate' : `these ${count} gates`} into a part
      </label>
      <div className="mt-1 flex gap-2">
        <input id="part-name" className="field" placeholder="Name" maxLength={30} value={name} onChange={(event) => setName(event.target.value)} />
        <button type="submit" className="btn btn-main">
          Make part
        </button>
      </div>
    </form>
  );
}

function NodeSettings({ design, circuit, node }: { design: Design; circuit: Circuit; node: Node }) {
  const store = useLatchStore();
  const { update, enter } = store.getState();
  return (
    <>
      <div>
        <h2>{node.kind === 'part' ? labelOf(design, node) : KIND_NAMES[node.kind]}</h2>
        <p className="text-muted">{RULES[node.kind]}</p>
      </div>
      {node.kind === 'part' && (
        <button type="button" className="btn btn-main" onClick={() => enter(node.id)}>
          Look inside
        </button>
      )}
      {node.name !== undefined && (
        <label className="block">
          <span className="font-medium">Name</span>
          <input className="field mt-1" maxLength={20} value={node.name} onChange={(event) => update(node.id, { name: event.target.value })} />
        </label>
      )}
      {hasInputCount(node.kind) && <Stepper label="Inputs" value={node.inputs ?? 2} min={2} max={LIMITS.inputs} onChange={(inputs) => update(node.id, { inputs })} />}
      {isGate(node.kind) && <Stepper label="Delay in ticks" value={delayOf(node)} min={1} max={LIMITS.delay} onChange={(delay) => update(node.id, { delay })} />}
      {node.kind === 'clock' && <Stepper label="Ticks on, then off" value={halfOf(node)} min={1} max={LIMITS.half} onChange={(half) => update(node.id, { half })} />}
      <Connections design={design} circuit={circuit} node={node} />
    </>
  );
}

function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (value: number) => void }) {
  return (
    <div className="flex items-center justify-between" role="group" aria-label={label}>
      <span className="font-medium">{label}</span>
      <span className="flex items-center rounded-md border border-edge">
        <button type="button" className="btn btn-quiet btn-icon h-8" aria-label={`Less: ${label}`} disabled={value <= min} onClick={() => onChange(value - 1)}>
          <Icon name="minus" size={16} />
        </button>
        <output className="w-7 text-center tabular-nums">{value}</output>
        <button type="button" className="btn btn-quiet btn-icon h-8" aria-label={`More: ${label}`} disabled={value >= max} onClick={() => onChange(value + 1)}>
          <Icon name="plus" size={16} />
        </button>
      </span>
    </div>
  );
}

const code = (pin: Pin) => `${pin.node}:${pin.port}`;

/** The same wires as on the canvas, for people who do not use a mouse. */
function Connections({ design, circuit, node }: { design: Design; circuit: Circuit; node: Node }) {
  const store = useLatchStore();
  const ports = inputPorts(design, node);
  if (ports.length === 0) return null;
  const inner = node.part ? design.circuits[node.part] : undefined;
  const portName = (port: string, i: number) => (inner ? (findNode(inner, port)?.name ?? '') : node.kind === 'digit' ? String(2 ** i) : ports.length === 1 ? 'Input' : `Input ${i + 1}`);

  const sources = circuit.nodes.flatMap((other) => outputPorts(design, other).map((port) => ({ pin: { node: other.id, port }, label: sourceName(design, other, port) })));
  const total = new Map<string, number>();
  for (const { label } of sources) total.set(label, (total.get(label) ?? 0) + 1);
  const used = new Map<string, number>();
  const options = sources.map(({ pin, label }) => {
    const number = (used.get(label) ?? 0) + 1;
    used.set(label, number);
    return { value: code(pin), pin, label: total.get(label)! > 1 ? `${label} (${number})` : label };
  });
  return (
    <fieldset className="space-y-1.5">
      <legend className="mb-1 font-medium">Connected to</legend>
      {ports.map((port, i) => {
        const wire = circuit.wires.find(({ to }) => to.node === node.id && to.port === port);
        return (
          <label key={port} className="flex items-center gap-2">
            <span className="w-16 shrink-0 truncate text-muted">{portName(port, i)}</span>
            <select
              className="field"
              value={wire ? code(wire.from) : ''}
              onChange={(event) => {
                const option = options.find(({ value }) => value === event.target.value);
                if (option) store.getState().link(option.pin, { node: node.id, port });
                else store.getState().unlink({ node: node.id, port });
              }}
            >
              <option value="">Nothing</option>
              {options.map(({ value, label }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        );
      })}
    </fieldset>
  );
}

function sourceName(design: Design, node: Node, port: string): string {
  const label = labelOf(design, node);
  if (!node.part) return label;
  return `${label}: ${findNode(design.circuits[node.part]!, port)?.name ?? ''}`;
}
