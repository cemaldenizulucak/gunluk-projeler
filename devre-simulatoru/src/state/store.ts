import { createStore } from 'zustand/vanilla';
import type { Example } from '../data/examples';
import { LIBRARY } from '../data/library';
import type { Glitch } from '../engine/analysis';
import { canPlace, connect, copyItems, importPart, makePart, pasteItems, partible, removeItems, updateNode, type Clip } from '../editor/edit';
import { boundsOf, fitView, GRID, nodeRect, nodeSize, snap, toWorld, zoomAt, type Point, type View } from '../editor/geometry';
import {
  circuitAt,
  circuitOf,
  findNode,
  freeName,
  LIMITS,
  MAIN,
  newId,
  nodesInOrder,
  partsInside,
  samePin,
  withCircuit,
  type Circuit,
  type Design,
  type Kind,
  type Node,
  type Pin,
} from '../engine/circuit';
import { OFF, ON, type Level } from '../engine/levels';
import { compile } from '../engine/netlist';
import { Simulator } from '../engine/simulator';
import { flatSize } from '../lib/file';
import type { Saved } from '../lib/storage';

export interface Selection {
  nodes: ReadonlySet<string>;
  wires: ReadonlySet<string>;
}

/** The question "why does this signal have this level at this tick?" */
export interface Question {
  net: number;
  label: string;
  time: number;
}

export type Tab = 'timing' | 'table' | 'item';

export interface State {
  design: Design;
  /** Parts that were opened one inside the other, from the main circuit down. */
  path: readonly string[];
  selection: Selection;
  view: View;
  screen: { width: number; height: number };
  simulator: Simulator;
  /** Goes up whenever the simulator has moved, because the simulator changes in place. */
  version: number;
  running: boolean;
  speed: number;
  /** Tick in the past that is on screen. Null shows the present. */
  cursor: number | null;
  /** The cursor is moving towards the present by itself. */
  replaying: boolean;
  question: Question | null;
  /** What to look for in the example that is open. */
  tip: string | null;
  message: string | null;
  tab: Tab;
  canUndo: boolean;
  canRedo: boolean;

  circuit(): Circuit;
  time(): number;
  open(design: Design, options?: { levels?: ReadonlyMap<string, Level>; tip?: string; flip?: string[]; speed?: number }): void;
  openExample(example: Example): void;
  enter(instance: string): void;
  leave(depth: number): void;

  add(kind: Kind, part?: string, at?: Point): void;
  update(id: string, change: Partial<Node>): void;
  rename(name: string): void;
  place(positions: ReadonlyMap<string, Point>, key: string): void;
  nudge(dx: number, dy: number): void;
  link(from: Pin, to: Pin): void;
  unlink(to: Pin): void;
  remove(): void;
  duplicate(): void;
  copy(): void;
  paste(): void;
  groupIntoPart(name: string): void;
  undo(): void;
  redo(): void;

  select(selection: { nodes?: Iterable<string>; wires?: Iterable<string> }): void;
  selectAll(): void;
  setView(view: View): void;
  setScreen(width: number, height: number): void;
  fit(): void;
  zoomBy(factor: number): void;

  toggle(id: string): void;
  setInputs(levels: readonly Level[]): void;
  showGlitch(glitch: Glitch, output: string): void;
  tick(): void;
  playPause(): void;
  stepForward(): void;
  stepBack(): void;
  setSpeed(speed: number): void;
  lookAt(time: number | null, question?: Omit<Question, 'time'>): void;
  /** Moves the cursor but keeps the question. */
  peek(time: number): void;
  say(message: string | null): void;
  setTab(tab: Tab): void;
}

export type Store = ReturnType<typeof createLatchStore>;

const NOTHING: Selection = { nodes: new Set(), wires: new Set() };
const HISTORY = 100;
const keep = (chosen: ReadonlySet<string>, existing: ReadonlySet<string>) => new Set([...chosen].filter((id) => existing.has(id)));

/** Everything that matters to the simulator. Places, names and switch positions are left out. */
const wiringOf = (design: Design) =>
  JSON.stringify(
    [...partsInside(design, MAIN)].map((id) => [
      id,
      design.circuits[id]!.nodes.map(({ id: node, kind, inputs, delay, half, part }) => [node, kind, inputs, delay, half, part]),
      design.circuits[id]!.wires,
    ]),
  );

export function createLatchStore(saved: Saved) {
  let past: Design[] = [];
  let future: Design[] = [];
  /** Changes with the same key are undone together, for example all steps of one drag. */
  let lastKey: string | null = null;
  let clip: Clip | null = null;

  return createStore<State>()((set, get) => {
    const show = (design: Design) => {
      const state = get();
      const changed: Partial<State> = { design, canUndo: past.length > 0, canRedo: future.length > 0 };
      if (wiringOf(design) !== wiringOf(state.design)) {
        // Signals keep their levels, so a memory does not forget when a gate is added next to it.
        changed.simulator = new Simulator(compile(design, MAIN), state.simulator.snapshot());
        changed.version = state.version + 1;
        changed.cursor = null;
        changed.replaying = false;
        changed.question = null;
      }
      let path = state.path;
      while (!circuitAt(design, path)) path = path.slice(0, -1);
      changed.path = path;
      const circuit = circuitAt(design, path)!;
      const nodes = new Set(circuit.nodes.map((node) => node.id));
      const wires = new Set(circuit.wires.map((wire) => `${wire.to.node}:${wire.to.port}`));
      changed.selection = path === state.path ? { nodes: keep(state.selection.nodes, nodes), wires: keep(state.selection.wires, wires) } : NOTHING;
      set(changed);
    };

    const commit = (design: Design, key: string | null = null): boolean => {
      const { design: before } = get();
      if (design === before) return true;
      if (flatSize(design, MAIN) > LIMITS.flat) {
        set({ message: `That would make more than ${LIMITS.flat.toLocaleString('en')} gates, counting the ones inside parts.` });
        return false;
      }
      if (key === null || key !== lastKey) past = [...past.slice(1 - HISTORY), before];
      future = [];
      lastKey = key;
      show(design);
      return true;
    };
    const commitCircuit = (circuit: Circuit, key: string | null = null) => commit(withCircuit(get().design, circuit), key);

    /** Undo is for the drawing. Switches stay where they are now. */
    const keepSwitches = (design: Design): Design => {
      const now = new Map(get().design.circuits[MAIN]!.nodes.map((node) => [node.id, node.on]));
      const main = circuitOf(design, MAIN);
      return withCircuit(design, { ...main, nodes: main.nodes.map((node) => (node.kind === 'input' && now.has(node.id) ? { ...node, on: now.get(node.id)! } : node)) });
    };

    /** Flips switches of the main circuit and returns to the present. */
    const flip = (positions: ReadonlyMap<string, boolean>): number => {
      const { design, simulator } = get();
      const main = circuitOf(design, MAIN);
      const time = simulator.set([...positions].map(([id, on]): [number, Level] => [simulator.netlist.index.get(id)!, on ? ON : OFF]));
      set({
        design: withCircuit(design, { ...main, nodes: main.nodes.map((node) => (positions.has(node.id) ? { ...node, on: positions.get(node.id)! } : node)) }),
        version: get().version + 1,
        cursor: null,
        replaying: false,
        question: null,
      });
      return time;
    };

    const moved = () => set((state) => ({ version: state.version + 1 }));

    return {
      design: saved.design,
      path: [],
      selection: NOTHING,
      view: { x: 0, y: 0, zoom: 1 },
      screen: { width: 0, height: 0 },
      simulator: new Simulator(compile(saved.design, MAIN), saved.levels),
      version: 0,
      running: true,
      speed: 5,
      cursor: null,
      replaying: false,
      question: null,
      tip: null,
      message: null,
      tab: 'timing',
      canUndo: false,
      canRedo: false,

      circuit: () => circuitAt(get().design, get().path)!,
      time: () => get().cursor ?? get().simulator.now,

      open: (design, { levels, tip, flip: switches, speed } = {}) => {
        past = [];
        future = [];
        lastKey = null;
        set((state) => ({
          design,
          path: [],
          selection: NOTHING,
          simulator: new Simulator(compile(design, MAIN), levels),
          version: state.version + 1,
          running: true,
          speed: speed ?? state.speed,
          cursor: null,
          replaying: false,
          question: null,
          tip: tip ?? null,
          message: null,
          canUndo: false,
          canRedo: false,
        }));
        get().fit();
        if (switches) flip(new Map(switches.map((id) => [id, !findNode(circuitOf(design, MAIN), id)?.on])));
      },
      openExample: ({ design, text, flip: switches, speed }) => get().open(design, { tip: text, flip: switches, speed }),
      enter: (instance) => {
        set((state) => ({ path: [...state.path, instance], selection: NOTHING, question: null }));
        lastKey = null;
        get().fit();
      },
      leave: (depth) => {
        set((state) => ({ path: state.path.slice(0, depth), selection: NOTHING, question: null }));
        lastKey = null;
        get().fit();
      },

      add: (kind, part, at) => {
        const { view, screen } = get();
        const circuit = get().circuit();
        if (circuit.nodes.length >= LIMITS.nodes) return set({ message: `A circuit can hold ${LIMITS.nodes} items. Turn some of them into a part.` });
        let design = get().design;
        if (part) {
          design = importPart(design, LIBRARY, part);
          if (!canPlace(design, circuit.id, part)) return set({ message: 'A part cannot be placed inside itself.' });
        }
        const node: Node = { id: newId(), kind, x: 0, y: 0 };
        if (part) node.part = part;
        if (kind === 'input' || kind === 'output' || kind === 'clock' || kind === 'digit') node.name = freeName(circuit, kind);
        const size = nodeSize(design, node);
        const spot = at ?? toWorld(view, { x: screen.width / 2, y: screen.height / 2 });
        node.x = snap(spot.x - size.width / 2);
        node.y = snap(spot.y - size.height / 2);
        // A click in the palette always aims at the middle, so step aside until the place is free.
        if (!at) while (circuit.nodes.some((other) => Math.abs(other.x - node.x) < 20 && Math.abs(other.y - node.y) < 20)) Object.assign(node, { x: node.x + 20, y: node.y + 20 });
        if (commit(withCircuit(design, { ...circuit, nodes: [...circuit.nodes, node] }))) set({ selection: { nodes: new Set([node.id]), wires: new Set() } });
      },
      update: (id, change) => void commit(updateNode(get().design, get().circuit().id, id, change), `update:${id}:${Object.keys(change).join()}`),
      rename: (name) => void commitCircuit({ ...get().circuit(), name }, 'rename'),
      place: (positions, key) => {
        const circuit = get().circuit();
        if (circuit.nodes.every((node) => !positions.has(node.id) || (positions.get(node.id)!.x === node.x && positions.get(node.id)!.y === node.y))) return;
        commitCircuit({ ...circuit, nodes: circuit.nodes.map((node) => ({ ...node, ...positions.get(node.id) })) }, key);
      },
      nudge: (dx, dy) => {
        const { selection } = get();
        const circuit = get().circuit();
        get().place(
          new Map(circuit.nodes.filter((node) => selection.nodes.has(node.id)).map((node) => [node.id, { x: node.x + dx * GRID, y: node.y + dy * GRID }])),
          `nudge:${[...selection.nodes].join()}`,
        );
      },
      link: (from, to) => {
        const circuit = get().circuit();
        const next = connect(circuit, from, to);
        if (next !== circuit) commitCircuit(next);
      },
      unlink: (to) => {
        const circuit = get().circuit();
        commitCircuit({ ...circuit, wires: circuit.wires.filter((wire) => !samePin(wire.to, to)) });
      },
      remove: () => {
        const { selection, design } = get();
        if (selection.nodes.size + selection.wires.size === 0) return;
        commit(removeItems(design, get().circuit().id, selection.nodes, selection.wires));
      },
      duplicate: () => {
        const kept = clip;
        get().copy();
        get().paste();
        clip = kept;
      },
      copy: () => {
        const { selection } = get();
        if (selection.nodes.size > 0) clip = copyItems(get().circuit(), selection.nodes);
      },
      paste: () => {
        const circuit = get().circuit();
        if (!clip) return;
        const { design } = get();
        if (clip.nodes.some((node) => node.part && !design.circuits[node.part])) return set({ message: 'The copied part is not in this design.' });
        if (clip.nodes.some((node) => node.part && !canPlace(design, circuit.id, node.part))) return set({ message: 'A part cannot be placed inside itself.' });
        if (circuit.nodes.length + clip.nodes.length > LIMITS.nodes) return set({ message: `A circuit can hold ${LIMITS.nodes} items.` });
        const { circuit: next, added } = pasteItems(circuit, clip, 30);
        clip = { ...clip, nodes: clip.nodes.map((node) => ({ ...node, x: node.x + 30, y: node.y + 30 })) };
        if (commitCircuit(next)) set({ selection: { nodes: new Set(added), wires: new Set() } });
      },
      groupIntoPart: (name) => {
        const { design, selection } = get();
        const circuit = get().circuit();
        if (partible(circuit, selection.nodes).length === 0) return;
        const made = makePart(design, circuit.id, selection.nodes, name.trim() || 'My part');
        if (made && commit(made.design)) set({ selection: { nodes: new Set([made.node]), wires: new Set() }, message: 'The part is in the list on the left. Double-click it to look inside.' });
      },
      undo: () => {
        const previous = past.at(-1);
        if (!previous) return;
        past = past.slice(0, -1);
        future = [...future, get().design];
        lastKey = null;
        show(keepSwitches(previous));
      },
      redo: () => {
        const next = future.at(-1);
        if (!next) return;
        future = future.slice(0, -1);
        past = [...past, get().design];
        lastKey = null;
        show(keepSwitches(next));
      },

      select: ({ nodes = [], wires = [] }) => set({ selection: { nodes: new Set(nodes), wires: new Set(wires) } }),
      selectAll: () =>
        set({
          selection: {
            nodes: new Set(
              get()
                .circuit()
                .nodes.map((node) => node.id),
            ),
            wires: new Set(),
          },
        }),
      setView: (view) => set({ view }),
      setScreen: (width, height) => {
        const { screen, view } = get();
        if (screen.width === width && screen.height === height) return;
        set({ screen: { width, height } });
        if (screen.width === 0) get().fit();
        // Keep what was in the middle in the middle.
        else set({ view: { ...view, x: view.x + (width - screen.width) / 2, y: view.y + (height - screen.height) / 2 } });
      },
      fit: () => {
        const { design, screen } = get();
        set({
          view: fitView(
            boundsOf(
              get()
                .circuit()
                .nodes.map((node) => nodeRect(design, node)),
            ),
            screen,
          ),
        });
      },
      zoomBy: (factor) => {
        const { view, screen } = get();
        set({ view: zoomAt(view, { x: screen.width / 2, y: screen.height / 2 }, factor) });
      },

      toggle: (id) => {
        const { simulator, path, running } = get();
        const net = simulator.netlist.index.get(id);
        if (path.length > 0 || net === undefined) return;
        const time = flip(new Map([[id, simulator.plannedLevel(net) !== ON]]));
        // While paused, the switch itself still moves. What follows from it waits.
        if (!running) simulator.advance(time);
        moved();
      },
      setInputs: (levels) => {
        const { simulator, running } = get();
        const inputs = nodesInOrder(circuitOf(get().design, MAIN), 'input', 'clock');
        const time = flip(new Map(inputs.flatMap((node, i): [string, boolean][] => (node.kind === 'input' ? [[node.id, levels[i] === ON]] : []))));
        if (!running) simulator.advance(time);
        moved();
      },
      showGlitch: ({ before, flipped, times }, output) => {
        const { simulator, design } = get();
        const main = circuitOf(design, MAIN);
        const inputs = nodesInOrder(main, 'input', 'clock');
        get().setInputs(before);
        simulator.run(2000);
        const time = flip(new Map([[inputs[flipped]!.id, before[flipped] !== ON]]));
        simulator.run(2000);
        const net = simulator.netlist.input([], output, '0');
        get().lookAt(time + times[0]!, { net, label: findNode(main, output)?.name ?? 'Output' });
        set({ tab: 'timing' });
      },
      tick: () => {
        const { cursor, replaying, running, simulator } = get();
        if (cursor !== null) {
          if (!replaying) return;
          // Once the last change has passed, looking back is over.
          if (cursor + 1 >= simulator.now) set({ cursor: null, replaying: false });
          else set({ cursor: cursor + 1 });
        } else if (running && !simulator.idle) {
          simulator.advance(simulator.now + 1);
          moved();
        }
      },
      playPause: () => set((state) => (state.cursor !== null ? { replaying: !state.replaying } : { running: !state.running })),
      stepForward: () => {
        const { cursor, simulator } = get();
        if (cursor !== null) {
          const next = simulator.neighbour(cursor, 1);
          set({ cursor: next === null || next >= simulator.now ? null : next, replaying: false, question: null });
          return;
        }
        if (simulator.next !== null) simulator.advance(simulator.next);
        set({ running: false });
        moved();
      },
      stepBack: () => {
        const previous = get().simulator.neighbour(get().time(), -1);
        if (previous !== null) set({ cursor: previous, replaying: false, question: null });
        else set({ running: false });
      },
      setSpeed: (speed) => set({ speed }),
      lookAt: (time, question) => {
        const { simulator } = get();
        if (time === null) return set({ cursor: null, replaying: false, question: null });
        const at = Math.min(simulator.now, Math.max(simulator.start, time));
        set({ cursor: at, replaying: false, question: question ? { ...question, time: at } : null });
      },
      peek: (time) => set({ cursor: time, replaying: false }),
      say: (message) => set({ message }),
      setTab: (tab) => set({ tab }),
    };
  });
}
