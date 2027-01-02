import { useEffect, useEffectEvent, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { refusal } from '../editor/edit';
import { GRID, nodeRect, overlaps, pinPoint, rectBetween, snap, toWorld, zoomAt, type Point, type Rect, type View } from '../editor/geometry';
import { junctions, routePath, routeWires } from '../editor/router';
import { findNode, inputPorts, KINDS, outputPorts, type Circuit, type Design, type Kind, type Node, type Pin } from '../engine/circuit';
import { ON, type Level } from '../engine/levels';
import { useLatch, useLatchStore } from '../state/context';
import { NodeView } from './scene/NodeView';
import { WireView } from './scene/WireView';
import { useReasons } from './useReasons';

export const DRAG_TYPE = 'application/x-latchwork';

interface PinRef extends Pin {
  side: 'in' | 'out';
}
interface Draft {
  from: PinRef;
  to: Point;
  target: PinRef | null;
}
type Gesture =
  | { kind: 'pan'; start: Point; view: View; moved: boolean }
  | { kind: 'pinch'; view: View; before: [Point, Point] }
  | { kind: 'move'; start: Point; places: Map<string, Point>; key: string; moved: boolean; node: string }
  | { kind: 'marquee'; start: Point; kept: ReadonlySet<string> }
  /** `again` when the pin was clicked while a wire was already following the pointer. */
  | { kind: 'wire'; start: Point; again: boolean };

const CLICK = 4;
const REACH = 22;
let gestures = 0;

export function Canvas() {
  const store = useLatchStore();
  const design = useLatch((state) => state.design);
  const circuit = useLatch((state) => state.circuit());
  const path = useLatch((state) => state.path);
  const view = useLatch((state) => state.view);
  const selection = useLatch((state) => state.selection);
  const simulator = useLatch((state) => state.simulator);
  const time = useLatch((state) => state.time());
  useLatch((state) => state.version);
  const reasons = useReasons();
  const svg = useRef<SVGSVGElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const pointers = useRef(new Map<number, Point>());
  const [draft, setDraft] = useState<Draft | null>(null);
  const [marquee, setMarquee] = useState<Rect | null>(null);

  const routes = useMemo(() => {
    const found = routeWires(design, circuit);
    return { wires: found.map((route) => ({ ...route, path: routePath(route.points) })), dots: junctions(found) };
  }, [design, circuit]);
  const { netlist } = simulator;
  const pinLevel = (pin: Pin, side: 'in' | 'out'): Level => simulator.levelAt(netlist[side === 'in' ? 'input' : 'output'](path, pin.node, pin.port), time);
  const wireLevels = new Map(circuit.wires.map((wire) => [`${wire.to.node}:${wire.to.port}`, pinLevel(wire.from, 'out')]));
  const steps = new Map(reasons.flatMap((reason) => (reason.node ? [[reason.node, reason.number] as const] : [])));

  const local = (event: { clientX: number; clientY: number }): Point => {
    const box = svg.current!.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };

  useEffect(() => {
    const element = svg.current!;
    const observer = new ResizeObserver(() => store.getState().setScreen(element.clientWidth, element.clientHeight));
    observer.observe(element);
    return () => observer.disconnect();
  }, [store]);

  // React attaches wheel listeners as passive, which would let the browser zoom the whole page.
  const onWheel = useEffectEvent((event: WheelEvent) => {
    event.preventDefault();
    const unit = event.deltaMode === 1 ? 16 : 1;
    const current = store.getState().view;
    if (event.ctrlKey || event.metaKey) store.getState().setView(zoomAt(current, local(event), Math.exp(Math.max(-60, Math.min(60, -event.deltaY * unit)) * 0.008)));
    else {
      const [dx, dy] = event.shiftKey && event.deltaX === 0 ? [event.deltaY, 0] : [event.deltaX, event.deltaY];
      store.getState().setView({ ...current, x: current.x - dx * unit, y: current.y - dy * unit });
    }
  });
  useEffect(() => {
    const element = svg.current!;
    const listener = (event: WheelEvent) => onWheel(event);
    element.addEventListener('wheel', listener, { passive: false });
    return () => element.removeEventListener('wheel', listener);
  }, []);

  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.button > 1) return;
    const screen = local(event);
    pointers.current.set(event.pointerId, screen);
    svg.current!.setPointerCapture?.(event.pointerId);
    const state = store.getState();
    if (pointers.current.size === 2) {
      setDraft(null);
      setMarquee(null);
      gesture.current = { kind: 'pinch', view: state.view, before: [...pointers.current.values()] as [Point, Point] };
      return;
    }
    if (pointers.current.size > 2) return;
    const world = toWorld(state.view, screen);
    if (draft && event.button === 0) {
      // Second click of a wire that was started with a click.
      setDraft({ ...draft, to: world, target: nearestPin(design, circuit, world, REACH / state.view.zoom, draft.from) });
      gesture.current = { kind: 'wire', start: world, again: true };
      return;
    }
    const data = (event.target as Element).closest<SVGElement>('[data-port],[data-node],[data-wire]')?.dataset ?? {};
    const more = event.shiftKey || event.ctrlKey || event.metaKey;
    if (event.button === 1) gesture.current = { kind: 'pan', start: screen, view: state.view, moved: true };
    else if (data.port !== undefined) {
      gesture.current = { kind: 'wire', start: world, again: false };
      setDraft({ from: { node: data.node!, port: data.port, side: data.side as 'in' | 'out' }, to: world, target: null });
    } else if (data.node !== undefined) {
      const id = data.node;
      const chosen = state.selection.nodes;
      if (more) state.select({ nodes: chosen.has(id) ? [...chosen].filter((other) => other !== id) : [...chosen, id] });
      else if (!chosen.has(id)) state.select({ nodes: [id] });
      const now = store.getState().selection.nodes;
      const places = new Map(circuit.nodes.filter((node) => now.has(node.id)).map((node) => [node.id, { x: node.x, y: node.y }]));
      gesture.current = { kind: 'move', start: world, places, key: `move:${++gestures}`, moved: false, node: more ? '' : id };
    } else if (data.wire !== undefined) state.select({ wires: more ? [...state.selection.wires, data.wire] : [data.wire] });
    else if (more) gesture.current = { kind: 'marquee', start: world, kept: state.selection.nodes };
    else gesture.current = { kind: 'pan', start: screen, view: state.view, moved: false };
  };

  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const screen = local(event);
    const state = store.getState();
    const world = toWorld(state.view, screen);
    if (draft && gesture.current?.kind !== 'pinch') setDraft({ ...draft, to: world, target: nearestPin(design, circuit, world, REACH / state.view.zoom, draft.from) });
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, screen);
    const current = gesture.current;
    switch (current?.kind) {
      case 'pan':
        if (!current.moved && Math.hypot(screen.x - current.start.x, screen.y - current.start.y) < CLICK) return;
        current.moved = true;
        state.setView({ ...current.view, x: current.view.x + screen.x - current.start.x, y: current.view.y + screen.y - current.start.y });
        return;
      case 'pinch': {
        const after = [...pointers.current.values()] as [Point, Point];
        if (after.length !== 2) return;
        const middle = ([a, b]: [Point, Point]) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
        const spread = ([a, b]: [Point, Point]) => Math.hypot(a.x - b.x, a.y - b.y);
        const from = middle(current.before);
        const to = middle(after);
        const zoomed = zoomAt(current.view, from, spread(after) / Math.max(1, spread(current.before)));
        state.setView({ ...zoomed, x: zoomed.x + to.x - from.x, y: zoomed.y + to.y - from.y });
        return;
      }
      case 'move': {
        const dx = world.x - current.start.x;
        const dy = world.y - current.start.y;
        if (!current.moved && Math.hypot(dx, dy) * state.view.zoom < CLICK) return;
        current.moved = true;
        state.place(new Map([...current.places].map(([id, place]) => [id, { x: snap(place.x + dx), y: snap(place.y + dy) }])), current.key);
        return;
      }
      case 'marquee': {
        const area = rectBetween(current.start, world);
        setMarquee(area);
        state.select({ nodes: [...current.kept, ...circuit.nodes.filter((node) => overlaps(nodeRect(design, node), area)).map((node) => node.id)] });
      }
    }
  };

  const onPointerEnd = (event: ReactPointerEvent<SVGSVGElement>) => {
    const cancelled = event.type === 'pointercancel';
    pointers.current.delete(event.pointerId);
    const current = gesture.current;
    gesture.current = null;
    setMarquee(null);
    const state = store.getState();
    if (current?.kind === 'pinch') {
      // One finger is still down: go on panning from here instead of jumping.
      const [rest] = pointers.current.values();
      if (rest) gesture.current = { kind: 'pan', start: rest, view: state.view, moved: true };
      return;
    }
    if (cancelled) return setDraft(null);
    if (current?.kind === 'pan' && !current.moved) state.select({});
    if (current?.kind === 'move' && !current.moved && current.node) {
      state.select({ nodes: [current.node] });
      state.toggle(current.node);
    }
    if (current?.kind !== 'wire' || !draft) return;
    const world = toWorld(state.view, local(event));
    const target = nearestPin(design, circuit, world, REACH / state.view.zoom, draft.from);
    const stayed = Math.hypot(world.x - current.start.x, world.y - current.start.y) * state.view.zoom < CLICK;
    // A click on a pin picks up a wire, and the next click puts it down.
    if (!target && stayed && !current.again) return;
    setDraft(null);
    if (target) finish(draft.from, target);
  };

  const finish = (from: PinRef, to: PinRef) => {
    const state = store.getState();
    const problem = refusal(from, to);
    if (problem) return state.say(problem);
    const [output, input] = from.side === 'out' ? [from, to] : [to, from];
    state.link({ node: output.node, port: output.port }, { node: input.node, port: input.port });
  };

  const onKeyDown = (event: KeyboardEvent<SVGSVGElement>) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const state = store.getState();
    const id = (event.target as Element).closest<SVGElement>('.node')?.dataset.node;
    const step = event.shiftKey ? 5 : 1;
    const arrow = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
    if (arrow) {
      if (state.selection.nodes.size > 0) state.nudge(arrow[0]!, arrow[1]!);
      else state.setView({ ...state.view, x: state.view.x - arrow[0]! * GRID * 5, y: state.view.y - arrow[1]! * GRID * 5 });
    } else if (event.key === 'Delete' || event.key === 'Backspace') state.remove();
    else if (event.key === 'Escape') {
      if (draft) setDraft(null);
      else state.select({});
    } else if ((event.key === 'Enter' || event.key === ' ') && id) {
      const node = findNode(circuit, id);
      if (node?.kind === 'part') state.enter(id);
      else state.toggle(id);
    } else return;
    event.preventDefault();
  };

  const dot = GRID * 2 * view.zoom;
  const ghost = draft && draftPath(design, circuit, draft);
  return (
    <div
      className="absolute inset-0"
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes(DRAG_TYPE)) event.preventDefault();
      }}
      onDrop={(event) => {
        const [kind, part] = event.dataTransfer.getData(DRAG_TYPE).split(':');
        if (!KINDS.includes(kind as Kind)) return;
        event.preventDefault();
        store.getState().add(kind as Kind, part, toWorld(view, local(event)));
      }}
    >
      <svg
        ref={svg}
        className="canvas size-full touch-none"
        role="application"
        aria-label="Circuit"
        aria-describedby="canvas-help"
        tabIndex={0}
        data-wiring={draft ? '' : undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onKeyDown={onKeyDown}
        onFocus={(event) => {
          // Tab moves the selection along. With a pointer, pointerdown has already set it.
          const id = (event.target as SVGElement).dataset.node;
          if (id && pointers.current.size === 0 && !selection.nodes.has(id)) store.getState().select({ nodes: [id] });
        }}
        onDoubleClick={(event) => {
          // The canvas has captured the pointer, so the event does not say what is under it.
          const id = document.elementFromPoint(event.clientX, event.clientY)?.closest<SVGElement>('.node')?.dataset.node;
          if (id && findNode(circuit, id)?.kind === 'part') store.getState().enter(id);
        }}
      >
        <defs>
          <pattern id="dots" width={dot} height={dot} x={view.x - dot / 2} y={view.y - dot / 2} patternUnits="userSpaceOnUse">
            <circle cx={dot / 2} cy={dot / 2} r={Math.max(0.6, view.zoom * 0.9)} fill="var(--dot)" />
          </pattern>
        </defs>
        {view.zoom > 0.4 && <rect width="100%" height="100%" fill="url(#dots)" />}
        <g transform={`translate(${view.x} ${view.y}) scale(${view.zoom})`}>
          {/* Wires that are on lie on top, so crossings stay readable. */}
          {routes.wires
            .toSorted((a, b) => Number(wireLevels.get(a.key) === ON) - Number(wireLevels.get(b.key) === ON))
            .map((route) => (
              <WireView key={route.key} id={route.key} path={route.path} level={wireLevels.get(route.key) ?? 2} selected={selection.wires.has(route.key)} />
            ))}
          {routes.dots.map(({ point, net, key }) => (
            <circle key={`${net}@${point.x},${point.y}`} cx={point.x} cy={point.y} r={4} fill={wireLevels.get(key) === ON ? 'var(--on)' : 'var(--off)'} pointerEvents="none" />
          ))}
          {circuit.nodes.map((node) => (
            <NodeView
              key={node.id}
              design={design}
              node={node}
              levels={levelsOf(design, node, pinLevel)}
              selected={selection.nodes.has(node.id)}
              step={steps.get(node.id) ?? null}
              wired={circuit.wires.flatMap(({ to }) => (to.node === node.id ? [to.port] : [])).join()}
              live={path.length === 0}
            />
          ))}
          {ghost && (
            <g pointerEvents="none">
              <path d={ghost.path} fill="none" stroke="var(--cause)" strokeWidth={2.5} strokeDasharray={draft.target ? undefined : '6 4'} />
              <circle cx={ghost.end.x} cy={ghost.end.y} r={draft.target ? 8 : 4} fill={draft.target ? 'none' : 'var(--cause)'} stroke="var(--cause)" strokeWidth={2.5} />
            </g>
          )}
          {marquee && <rect {...marquee} fill="var(--cause)" fillOpacity={0.08} stroke="var(--cause)" strokeWidth={1 / view.zoom} />}
        </g>
      </svg>
      <p id="canvas-help" className="sr-only">
        Tab moves between items, arrow keys move the selected one, Enter flips a switch or opens a part, Delete removes. Inputs can be connected in the panel for the selected item.
      </p>
    </div>
  );
}

const levelsOf = (design: Design, node: Node, read: (pin: Pin, side: 'in' | 'out') => Level) =>
  [...inputPorts(design, node).map((port) => read({ node: node.id, port }, 'in')), ...outputPorts(design, node).map((port) => read({ node: node.id, port }, 'out'))].join('');

/** The closest pin of another node. A pin that fits wins over one that does not. */
function nearestPin(design: Design, circuit: Circuit, at: Point, reach: number, from: PinRef): PinRef | null {
  let best: { pin: PinRef; distance: number } | null = null;
  for (const node of circuit.nodes)
    for (const side of ['in', 'out'] as const)
      for (const port of side === 'in' ? inputPorts(design, node) : outputPorts(design, node)) {
        if (node.id === from.node && port === from.port && side === from.side) continue;
        const point = pinPoint(design, node, side, port);
        const distance = Math.hypot(point.x - at.x, point.y - at.y) * (side === from.side ? 2 : 1);
        if (distance <= reach && (!best || distance < best.distance)) best = { pin: { node: node.id, port, side }, distance };
      }
  return best?.pin ?? null;
}

function draftPath(design: Design, circuit: Circuit, { from, to, target }: Draft): { path: string; end: Point } | null {
  const point = (pin: PinRef) => {
    const node = findNode(circuit, pin.node);
    return node && pinPoint(design, node, pin.side, pin.port);
  };
  const start = point(from);
  if (!start) return null;
  const end = (target && point(target)) ?? to;
  const middle = (start.x + end.x) / 2;
  return { path: `M${start.x} ${start.y}H${middle}V${end.y}H${end.x}`, end };
}
