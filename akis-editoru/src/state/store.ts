import { createStore } from 'zustand/vanilla';
import { checkConnection, connect, findNode, removeItems, type Connection, type Flow, type FlowNode } from '../engine/graph';
import { defOf, suggestColumn, type NodeType, type Param, type Params } from '../engine/nodes';
import { createRunner, type Results } from '../engine/runner';
import { boundsOf, freeSpot, GRID, nodeRect, snap, type Point } from '../flow/geometry';
import { arrange } from '../flow/layout';
import { fitView, revealRect, zoomAt, type Viewport } from '../flow/viewport';

export interface Selection {
  nodes: ReadonlySet<string>;
  edges: ReadonlySet<string>;
}

interface Snapshot {
  flow: Flow;
  selection: Selection;
}

export interface PortRef {
  node: string;
  port: string;
  side: 'in' | 'out';
}

/** The list for choosing a new node. With `port`, only nodes that fit that port are offered. */
export interface Picker {
  at: Point;
  screen: Point;
  port?: PortRef;
}

export interface FlowState {
  flow: Flow;
  selection: Selection;
  results: Results;
  /** Nodes calculated by the last change that needed a calculation. */
  calculated: number;
  past: Snapshot[];
  future: Snapshot[];
  /** Changes with the same key in a row (one drag, typing in one field) are one undo step. */
  mergeKey: string | null;
  view: Viewport;
  /** Size of the canvas on the screen. */
  screen: { width: number; height: number };
  picker: Picker | null;
  clipboard: Flow | null;
  message: string | null;

  addNode: (type: NodeType, at: Point) => string;
  /** Adds a node and wires it to a port that was dragged onto empty space. */
  addConnected: (type: NodeType, at: Point, port: PortRef) => void;
  connect: (connection: Connection) => boolean;
  /** Moves the end of a wire to another input in one undo step. */
  reconnect: (edgeId: string, connection: Connection) => void;
  disconnect: (edgeId: string) => void;
  setParam: (nodeId: string, id: string, value: Param) => void;
  setLabel: (nodeId: string, label: string) => void;
  placeNodes: (positions: ReadonlyMap<string, Point>, mergeKey: string) => void;
  nudge: (dx: number, dy: number) => void;
  removeSelection: () => void;
  copy: () => void;
  paste: () => void;
  duplicate: () => void;
  arrange: () => void;
  open: (flow: Flow) => void;
  undo: () => void;
  redo: () => void;
  select: (selection: { nodes?: Iterable<string>; edges?: Iterable<string> }) => void;
  toggleNode: (id: string) => void;
  selectAll: () => void;
  endMerge: () => void;
  setView: (view: Viewport) => void;
  setScreen: (width: number, height: number) => void;
  /** Shows the whole flow. With `readable`, a large flow is shown from its start instead of very small. */
  fit: (readable?: boolean) => void;
  /** Brings the selected node into view. On narrow screens the settings sheet covers the lower half. */
  reveal: () => void;
  /** Zooms around the middle of the canvas. */
  zoomBy: (factor: number) => void;
  openPicker: (picker: Picker | null) => void;
  say: (message: string | null) => void;
}

const HISTORY = 100;
const READABLE_ZOOM = 0.6;
/** Window width under which the settings are a sheet over the canvas (Tailwind's `md`). */
const SHEET_BELOW = 768;
export const NOTHING: Selection = { nodes: new Set(), edges: new Set() };

/** Smallest free name such as n12. Ids from files may have any form, so taken ones are checked. */
function freeId(prefix: string, taken: ReadonlySet<string>): string {
  let number = taken.size + 1;
  while (taken.has(`${prefix}${number}`)) number++;
  return `${prefix}${number}`;
}
const nodeId = (flow: Flow) => freeId('n', new Set(flow.nodes.map((node) => node.id)));
const edgeId = (flow: Flow) => freeId('e', new Set(flow.edges.map((edge) => edge.id)));

export function createFlowStore(initial: Flow) {
  const run = createRunner();
  const first = run(initial);
  /** Nodes calculated while looking for columns, before the change itself is applied. */
  let early = 0;

  return createStore<FlowState>()((set, get) => {
    const calculate = (flow: Flow): Partial<FlowState> => {
      const { results, calculated: late } = run(flow);
      const calculated = Math.max(early, late);
      early = 0;
      return calculated > 0 ? { results, calculated } : { results };
    };

    /** Every change to the flow goes through here: undo history, calculation and selection in one update. */
    const change = (flow: Flow, options: { selection?: Selection; mergeKey?: string; movesOnly?: boolean } = {}) => {
      const state = get();
      if (flow === state.flow) return;
      const merge = options.mergeKey !== undefined && options.mergeKey === state.mergeKey;
      set({
        flow,
        selection: options.selection ?? state.selection,
        past: merge ? state.past : [...state.past.slice(1 - HISTORY), { flow: state.flow, selection: state.selection }],
        future: [],
        mergeKey: options.mergeKey ?? null,
        ...(options.movesOnly ? {} : calculate(flow)),
      });
    };

    const updateNode = (flow: Flow, id: string, update: (node: FlowNode) => FlowNode): Flow => ({ ...flow, nodes: flow.nodes.map((node) => (node.id === id ? update(node) : node)) });

    /** Fills empty column settings of a node from the tables that are now connected to it. */
    const fillColumns = (flow: Flow, id: string): Flow => {
      const node = findNode(flow, id);
      if (!node) return flow;
      const { results, calculated } = run(flow);
      early = calculated;
      const found: Params = {};
      for (const field of defOf(node.type).fields) {
        if (field.kind !== 'column' || node.params[field.id] !== '') continue;
        const edge = flow.edges.find((candidate) => candidate.target === id && candidate.targetPort === field.of);
        const source = edge && results.get(edge.source);
        const value = source?.status === 'ok' ? source.outputs[edge!.sourcePort] : undefined;
        if (value?.type === 'table') found[field.id] = suggestColumn(value.table, field.prefer);
      }
      return Object.keys(found).length === 0 ? flow : updateNode(flow, id, (current) => ({ ...current, params: { ...current.params, ...found } }));
    };

    const withNode = (flow: Flow, type: NodeType, at: Point): [Flow, string] => {
      const id = nodeId(flow);
      const node: FlowNode = { id, type, label: '', ...freeSpot(flow, type, at), params: { ...defOf(type).defaults } };
      return [{ ...flow, nodes: [...flow.nodes, node] }, id];
    };

    const insertCopy = (source: Flow) => {
      const { flow } = get();
      const ids = new Map<string, string>();
      const taken = new Set(flow.nodes.map((node) => node.id));
      const nodes = source.nodes.map((node) => {
        const id = freeId('n', taken);
        taken.add(id);
        ids.set(node.id, id);
        return { ...node, id, x: node.x + 4 * GRID, y: node.y + 4 * GRID };
      });
      let next: Flow = { ...flow, nodes: [...flow.nodes, ...nodes] };
      for (const edge of source.edges) next = connect(next, { sourcePort: edge.sourcePort, targetPort: edge.targetPort, source: ids.get(edge.source)!, target: ids.get(edge.target)! }, edgeId(next));
      change(next, { selection: { nodes: new Set(ids.values()), edges: new Set() } });
      return nodes;
    };

    const selectedPart = (): Flow | null => {
      const { flow, selection } = get();
      const nodes = flow.nodes.filter((node) => selection.nodes.has(node.id));
      return nodes.length === 0 ? null : { nodes, edges: flow.edges.filter((edge) => selection.nodes.has(edge.source) && selection.nodes.has(edge.target)) };
    };

    const travel = (from: 'past' | 'future', to: 'past' | 'future') => {
      const state = get();
      const target = state[from].at(-1);
      if (!target) return;
      set({
        ...target,
        [from]: state[from].slice(0, -1),
        [to]: [...state[to], { flow: state.flow, selection: state.selection }],
        mergeKey: null,
        ...calculate(target.flow),
      });
    };

    return {
      flow: initial,
      selection: NOTHING,
      results: first.results,
      calculated: first.calculated,
      past: [],
      future: [],
      mergeKey: null,
      view: { x: 0, y: 0, zoom: 1 },
      screen: { width: 0, height: 0 },
      picker: null,
      clipboard: null,
      message: null,

      addNode: (type, at) => {
        const [flow, id] = withNode(get().flow, type, at);
        change(flow, { selection: { nodes: new Set([id]), edges: new Set() } });
        get().reveal();
        return id;
      },

      addConnected: (type, at, port) => {
        const [flow, id] = withNode(get().flow, type, at);
        const def = defOf(type);
        const candidates: Connection[] =
          port.side === 'out'
            ? def.inputs.map((input) => ({ source: port.node, sourcePort: port.port, target: id, targetPort: input.id }))
            : def.outputs.map((output) => ({ source: id, sourcePort: output.id, target: port.node, targetPort: port.port }));
        const connection = candidates.find((candidate) => checkConnection(flow, candidate).ok);
        const next = connection ? fillColumns(connect(flow, connection, edgeId(flow)), connection.target) : flow;
        change(next, { selection: { nodes: new Set([id]), edges: new Set() } });
        get().reveal();
      },

      connect: (connection) => {
        const { flow } = get();
        const check = checkConnection(flow, connection);
        if (!check.ok) {
          set({ message: check.reason });
          return false;
        }
        const exists = flow.edges.some((edge) => edge.source === connection.source && edge.sourcePort === connection.sourcePort && edge.target === connection.target && edge.targetPort === connection.targetPort);
        if (!exists) change(fillColumns(connect(flow, connection, edgeId(flow)), connection.target));
        return true;
      },

      reconnect: (id, connection) => {
        const { flow } = get();
        const rest = removeItems(flow, new Set(), new Set([id]));
        if (checkConnection(rest, connection).ok) change(fillColumns(connect(rest, connection, id), connection.target), { selection: NOTHING });
      },

      disconnect: (id) => change(removeItems(get().flow, new Set(), new Set([id])), { selection: { nodes: get().selection.nodes, edges: new Set() } }),

      setParam: (id, param, value) => {
        const { flow } = get();
        if (findNode(flow, id)?.params[param] === value) return;
        change(updateNode(flow, id, (node) => ({ ...node, params: { ...node.params, [param]: value } })), { mergeKey: `param:${id}:${param}` });
      },

      setLabel: (id, label) => change(updateNode(get().flow, id, (node) => ({ ...node, label })), { mergeKey: `label:${id}` }),

      placeNodes: (positions, mergeKey) => {
        const { flow } = get();
        const moved = flow.nodes.some((node) => {
          const to = positions.get(node.id);
          return to && (to.x !== node.x || to.y !== node.y);
        });
        if (moved) change({ ...flow, nodes: flow.nodes.map((node) => ({ ...node, ...positions.get(node.id) })) }, { mergeKey, movesOnly: true });
      },

      nudge: (dx, dy) => {
        const { flow, selection } = get();
        const positions = new Map(flow.nodes.filter((node) => selection.nodes.has(node.id)).map((node) => [node.id, { x: snap(node.x) + dx * GRID, y: snap(node.y) + dy * GRID }]));
        get().placeNodes(positions, 'nudge');
        get().reveal();
      },

      removeSelection: () => {
        const { flow, selection } = get();
        if (selection.nodes.size + selection.edges.size > 0) change(removeItems(flow, selection.nodes, selection.edges), { selection: NOTHING });
      },

      copy: () => {
        const part = selectedPart();
        if (part) set({ clipboard: part });
      },

      paste: () => {
        const { clipboard } = get();
        // The clipboard moves along, so pasting again does not land on the first copy.
        if (clipboard) set({ clipboard: { ...clipboard, nodes: insertCopy(clipboard).map((node, index) => ({ ...node, id: clipboard.nodes[index]!.id })) } });
      },

      duplicate: () => {
        const part = selectedPart();
        if (part) insertCopy(part);
      },

      arrange: () => {
        const { flow } = get();
        get().placeNodes(arrange(flow), 'arrange');
        set({ mergeKey: null });
        get().fit();
      },

      open: (flow) => {
        change(flow, { selection: NOTHING });
        get().fit(true);
      },
      undo: () => travel('past', 'future'),
      redo: () => travel('future', 'past'),
      select: ({ nodes = [], edges = [] }) => set({ selection: { nodes: new Set(nodes), edges: new Set(edges) }, mergeKey: null }),
      toggleNode: (id) => {
        const nodes = new Set(get().selection.nodes);
        if (!nodes.delete(id)) nodes.add(id);
        set({ selection: { nodes, edges: new Set() }, mergeKey: null });
      },
      selectAll: () => set({ selection: { nodes: new Set(get().flow.nodes.map((node) => node.id)), edges: new Set() } }),
      endMerge: () => set({ mergeKey: null }),
      setView: (view) => set({ view }),
      setScreen: (width, height) => {
        const first = get().screen.width === 0;
        set({ screen: { width, height } });
        if (first) get().fit(true);
        else get().reveal();
      },
      fit: (readable = false) => set(({ flow, screen }) => ({ view: fitView(boundsOf(flow.nodes.map(nodeRect)), screen, 32, readable ? READABLE_ZOOM : undefined) })),
      reveal: () => {
        const { flow, selection, screen, view } = get();
        const node = selection.nodes.size === 1 ? findNode(flow, [...selection.nodes][0]!) : undefined;
        if (!node || screen.width === 0) return;
        const height = window.innerWidth < SHEET_BELOW ? screen.height * 0.5 : screen.height;
        set({ view: revealRect(view, nodeRect(node), { width: screen.width, height }) });
      },
      zoomBy: (factor) => set(({ view, screen }) => ({ view: zoomAt(view, { x: screen.width / 2, y: screen.height / 2 }, factor) })),
      openPicker: (picker) => set({ picker }),
      say: (message) => set({ message }),
    };
  });
}

export type FlowStore = ReturnType<typeof createFlowStore>;
