import { defOf, GROUPS, NODE_TYPES, type NodeType } from '../engine/nodes';
import { nodeSize } from '../flow/geometry';
import { toWorld } from '../flow/viewport';
import { useFlowStore } from '../state/context';
import { DRAG_TYPE } from './FlowCanvas';
import { PortDot } from './PortDot';

/** All node types. A click adds one in the middle of the canvas; dragging puts it where it is dropped. */
export function Palette() {
  const store = useFlowStore();
  const add = (type: NodeType) => {
    const { view, screen, addNode } = store.getState();
    const middle = toWorld(view, { x: screen.width / 2, y: screen.height / 2 });
    const size = nodeSize({ type });
    addNode(type, { x: middle.x - size.width / 2, y: middle.y - size.height / 2 });
  };
  return (
    <nav aria-label="Add a node" className="hidden w-52 shrink-0 overflow-y-auto border-r border-line bg-panel px-2 py-3 md:block">
      {GROUPS.map((group) => (
        <section key={group} className="mb-4">
          <h2 className="px-2 pb-1 text-sm text-muted">{group}</h2>
          <ul>
            {NODE_TYPES.filter((type) => defOf(type).group === group).map((type) => {
              const def = defOf(type);
              return (
                <li key={type}>
                  <button
                    type="button"
                    draggable
                    title={def.about}
                    className="flex w-full cursor-grab items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm font-medium hover:bg-sunken"
                    onClick={() => add(type)}
                    onDragStart={(event) => {
                      event.dataTransfer.setData(DRAG_TYPE, type);
                      event.dataTransfer.effectAllowed = 'copy';
                    }}
                  >
                    <PortDot type={(def.outputs[0] ?? def.inputs[0])?.type ?? 'table'} />
                    {def.title}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </nav>
  );
}
