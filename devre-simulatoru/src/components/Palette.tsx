import { LIBRARY } from '../data/library';
import { nodeSize } from '../editor/geometry';
import { GATES, inputPorts, KIND_NAMES, MAIN, type Gate, type Kind } from '../engine/circuit';
import { useLatch, useLatchStore } from '../state/context';
import { DRAG_TYPE } from './Canvas';
import { GateSymbol } from './scene/GateSymbol';

const PINS: Kind[] = ['input', 'clock', 'output', 'digit'];

/** Click to add in the middle, or drag to a place. */
export function Palette() {
  const design = useLatch((state) => state.design);
  const own = Object.values(design.circuits).filter((circuit) => circuit.id !== MAIN && !LIBRARY.circuits[circuit.id]);
  const ready = Object.values(LIBRARY.circuits).map((circuit) => design.circuits[circuit.id] ?? circuit);
  return (
    <nav
      aria-label="Add"
      className="flex shrink-0 items-center gap-1 border-line bg-panel p-2 max-lg:overflow-x-auto max-lg:border-b lg:w-44 lg:flex-col lg:items-stretch lg:gap-4 lg:overflow-y-auto lg:border-r lg:p-3"
    >
      <Group title="Inputs and outputs">
        {PINS.map((kind) => (
          <Item key={kind} kind={kind} label={KIND_NAMES[kind]} />
        ))}
      </Group>
      <Group title="Gates">
        {GATES.map((gate) => (
          <Item key={gate} kind={gate} label={KIND_NAMES[gate]} gate={gate} />
        ))}
      </Group>
      <Group title="Parts" wide>
        {[...own, ...ready].map((circuit) => (
          <Item key={circuit.id} kind="part" part={circuit.id} label={circuit.name} />
        ))}
      </Group>
    </nav>
  );
}

function Group({ title, wide, children }: { title: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-1.5 max-lg:sr-only">{title}</h2>
      <div className={`flex items-center gap-1 lg:grid lg:items-stretch ${wide ? 'lg:grid-cols-1' : 'lg:grid-cols-2'}`}>{children}</div>
    </section>
  );
}

function Item({ kind, part, label, gate }: { kind: Kind; part?: string; label: string; gate?: Gate }) {
  const store = useLatchStore();
  const sample = gate && { id: '', kind: gate, x: 0, y: 0 };
  const height = sample ? nodeSize(LIBRARY, sample).height : 0;
  return (
    <button
      type="button"
      className={`flex shrink-0 items-center rounded-md border border-line hover:border-edge hover:bg-sunken ${gate ? 'flex-col px-1 pt-1.5 pb-1 max-lg:w-14 max-lg:pt-0.5 max-lg:pb-0 max-lg:[&>svg]:h-6' : 'min-h-9 px-2.5 py-1 text-left max-lg:whitespace-nowrap'} ${kind !== 'part' && !gate ? 'justify-center' : ''}`}
      draggable
      aria-label={`Add ${label}`}
      onDragStart={(event) => {
        event.dataTransfer.setData(DRAG_TYPE, part ? `part:${part}` : kind);
        event.dataTransfer.effectAllowed = 'copy';
      }}
      onClick={() => store.getState().add(kind, part)}
    >
      {sample && (
        <svg width={48} height={32} viewBox="0 0 60 40" aria-hidden="true">
          <GateSymbol gate={sample.kind} height={height} pins={inputPorts(LIBRARY, sample).length === 1 ? [20] : [10, 30]} />
        </svg>
      )}
      <span className={gate ? 'text-sm' : ''}>{label}</span>
    </button>
  );
}
