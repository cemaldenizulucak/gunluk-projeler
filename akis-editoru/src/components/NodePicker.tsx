import { useEffect, useRef, useState } from 'react';
import { defOf, NODE_TYPES, type NodeType } from '../engine/nodes';
import { HEADER, nodeSize, PORT_ROW } from '../flow/geometry';
import { typesFor } from '../flow/wiring';
import { useFlow, useFlowStore } from '../state/context';
import type { Picker } from '../state/store';
import { PortDot } from './PortDot';

const WIDTH = 264;
const HEIGHT = 320;

export function NodePicker() {
  const picker = useFlow((state) => state.picker);
  return picker && <PickerList key={`${picker.at.x}/${picker.at.y}`} picker={picker} />;
}

/** Search list for a new node. Opened from the end of a wire, it offers only nodes that fit. */
function PickerList({ picker }: { picker: Picker }) {
  const store = useFlowStore();
  const screen = useFlow((state) => state.screen);
  const root = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const { flow, openPicker, addNode, addConnected } = store.getState();
  const words = query.toLowerCase().trim();
  const types = (picker.port ? typesFor(flow, picker.port) : NODE_TYPES).filter((type) => `${defOf(type).title} ${defOf(type).about}`.toLowerCase().includes(words));

  useEffect(() => {
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) openPicker(null);
    };
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [openPicker]);
  useEffect(() => {
    root.current?.querySelector('[aria-selected=true]')?.scrollIntoView?.({ block: 'nearest' });
  }, [active]);

  const choose = (type: NodeType) => {
    openPicker(null);
    const { width } = nodeSize({ type });
    if (!picker.port) return addNode(type, { x: picker.at.x - width / 2, y: picker.at.y - HEADER / 2 });
    // Put the first port of the new node at the end of the wire.
    return addConnected(type, { x: picker.at.x - (picker.port.side === 'out' ? 0 : width), y: picker.at.y - HEADER - 6 - PORT_ROW / 2 }, picker.port);
  };

  return (
    <div
      ref={root}
      role="dialog"
      aria-label={picker.port ? 'Add a connected node' : 'Add a node'}
      className="absolute z-30 flex flex-col overflow-hidden rounded-lg border border-edge bg-panel shadow-xl"
      style={{ width: WIDTH, maxHeight: HEIGHT, left: Math.max(8, Math.min(picker.screen.x, screen.width - WIDTH - 8)), top: Math.max(8, Math.min(picker.screen.y, screen.height - HEIGHT - 8)) }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') openPicker(null);
        else if (event.key === 'ArrowDown') setActive(Math.min(active + 1, types.length - 1));
        else if (event.key === 'ArrowUp') setActive(Math.max(active - 1, 0));
        else if (event.key === 'Enter' && types[active]) choose(types[active]);
        else return;
        event.preventDefault();
        event.stopPropagation();
      }}
    >
      <input
        autoFocus
        className="border-b border-line bg-transparent px-3 py-2.5 text-base outline-none md:text-sm"
        placeholder={picker.port ? 'Connect to a new…' : 'Search nodes'}
        role="combobox"
        aria-label="Search nodes"
        aria-expanded="true"
        aria-controls="picker-list"
        aria-activedescendant={types[active] && `picker-${types[active]}`}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(0);
        }}
      />
      <ul id="picker-list" role="listbox" aria-label="Nodes" className="overflow-y-auto p-1">
        {types.map((type, index) => {
          const def = defOf(type);
          return (
            <li
              key={type}
              id={`picker-${type}`}
              role="option"
              aria-selected={index === active}
              className={`flex cursor-pointer gap-2 rounded-md px-2 py-1.5 text-sm ${index === active ? 'bg-sunken' : ''}`}
              onPointerMove={() => setActive(index)}
              onClick={() => choose(type)}
            >
              <span className="mt-0.5">
                <PortDot type={(def.outputs[0] ?? def.inputs[0])?.type ?? 'table'} />
              </span>
              <span>
                <span className="block font-medium">{def.title}</span>
                <span className="block text-muted">{def.about}</span>
              </span>
            </li>
          );
        })}
        {types.length === 0 && <li className="px-2 py-3 text-sm text-muted">No node matches “{query}”.</li>}
      </ul>
    </div>
  );
}
