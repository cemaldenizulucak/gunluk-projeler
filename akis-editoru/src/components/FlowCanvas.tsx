import { useEffect, useEffectEvent, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { findNode, inputPort, outputPort, type Connection } from '../engine/graph';
import { isNodeType } from '../engine/nodes';
import { describeValue } from '../engine/values';
import { boundsOf, GRID, nodeRect, nodeSize, overlaps, portPoint, rectBetween, snap, wireMiddle, wirePath, type Point, type Rect } from '../flow/geometry';
import { pinch, toWorld, zoomAt, type Viewport } from '../flow/viewport';
import { findTarget, openPorts, type Target } from '../flow/wiring';
import { FONT, textWidth } from '../lib/measure';
import { sliderValue } from '../lib/scale';
import { useFlow, useFlowStore } from '../state/context';
import type { PortRef } from '../state/store';
import { FlowScene } from './scene/FlowScene';
import { PAD } from './scene/NodeCard';

export const DRAG_TYPE = 'application/x-millrace-node';

interface WireDraft {
  from: PortRef;
  to: Point;
  target: Target | null;
  /** The existing wire that was picked up at its end. */
  moving: string | null;
}

/** What the pressed pointer is doing. Lives in a ref, because it does not affect what is drawn. */
type Gesture =
  | { kind: 'pan'; start: Point; view: Viewport; moved: boolean }
  | { kind: 'pinch'; view: Viewport; before: [Point, Point] }
  | { kind: 'move'; start: Point; origins: Map<string, Point>; key: string; moved: boolean; clicked: string }
  | { kind: 'marquee'; start: Point; keep: ReadonlySet<string> }
  | { kind: 'slider'; node: string }
  | { kind: 'wire'; start: Point };

const CLICK_DISTANCE = 4;
const PORT_REACH = 26;
let gestureCount = 0;

export function FlowCanvas() {
  const store = useFlowStore();
  const flow = useFlow((state) => state.flow);
  const results = useFlow((state) => state.results);
  const selection = useFlow((state) => state.selection);
  const view = useFlow((state) => state.view);
  const svg = useRef<SVGSVGElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const pointers = useRef(new Map<number, Point>());
  const [draft, setDraft] = useState<WireDraft | null>(null);
  const [marquee, setMarquee] = useState<Rect | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);

  const screenPoint = (event: { clientX: number; clientY: number }): Point => {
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
    const state = store.getState();
    const unit = event.deltaMode === 1 ? 16 : 1;
    if (event.ctrlKey || event.metaKey) state.setView(zoomAt(state.view, screenPoint(event), Math.exp(Math.max(-60, Math.min(60, -event.deltaY * unit)) * 0.008)));
    else {
      const [dx, dy] = event.shiftKey && event.deltaX === 0 ? [event.deltaY, 0] : [event.deltaX, event.deltaY];
      state.setView({ ...state.view, x: state.view.x - dx * unit, y: state.view.y - dy * unit });
    }
  });
  useEffect(() => {
    const element = svg.current!;
    const listener = (event: WheelEvent) => onWheel(event);
    // After a tap, browsers send mouse events to whatever is there now: often the settings sheet that just opened.
    const onTouchEnd = (event: TouchEvent) => event.preventDefault();
    element.addEventListener('wheel', listener, { passive: false });
    element.addEventListener('touchend', onTouchEnd, { passive: false });
    return () => {
      element.removeEventListener('wheel', listener);
      element.removeEventListener('touchend', onTouchEnd);
    };
  }, []);

  const slide = (nodeId: string, world: Point) => {
    const node = findNode(store.getState().flow, nodeId);
    if (!node) return;
    const share = (world.x - node.x - PAD) / (nodeSize(node).width - PAD * 2);
    store.getState().setParam(nodeId, 'value', sliderValue(share, Number(node.params.min), Number(node.params.max), Number(node.params.step)));
  };

  const startWire = (data: DOMStringMap, world: Point) => {
    const state = store.getState();
    let from: PortRef = { node: data.node!, port: data.port!, side: data.side as 'in' | 'out' };
    // Pressing an input that has a wire picks up that wire; its other end stays where it is.
    const existing = from.side === 'in' ? state.flow.edges.find((edge) => edge.target === from.node && edge.targetPort === from.port) : undefined;
    if (existing) from = { node: existing.source, port: existing.sourcePort, side: 'out' };
    gesture.current = { kind: 'wire', start: world };
    setDraft({ from, to: world, target: null, moving: existing?.id ?? null });
  };

  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.button > 1) return;
    const screen = screenPoint(event);
    pointers.current.set(event.pointerId, screen);
    svg.current!.setPointerCapture?.(event.pointerId);
    const state = store.getState();
    state.endMerge();
    if (pointers.current.size === 2) {
      setDraft(null);
      setMarquee(null);
      gesture.current = { kind: 'pinch', view: state.view, before: [...pointers.current.values()] as [Point, Point] };
      return;
    }
    if (pointers.current.size > 2) return;

    const world = toWorld(state.view, screen);
    const hit = (event.target as Element).closest<SVGElement>('[data-port],[data-slider],[data-node],[data-edge]');
    const data = hit?.dataset ?? {};
    const additive = event.shiftKey || event.ctrlKey || event.metaKey;
    if (event.button === 1) gesture.current = { kind: 'pan', start: screen, view: state.view, moved: true };
    else if (data.port !== undefined) startWire(data, world);
    else if (data.slider !== undefined) {
      state.select({ nodes: [data.node!] });
      gesture.current = { kind: 'slider', node: data.node! };
      slide(data.node!, world);
    } else if (data.node !== undefined) {
      const id = data.node;
      if (additive) state.toggleNode(id);
      else if (!state.selection.nodes.has(id)) state.select({ nodes: [id] });
      const { flow: current, selection: now } = store.getState();
      const origins = new Map(current.nodes.filter((node) => now.nodes.has(node.id)).map((node) => [node.id, { x: node.x, y: node.y }]));
      gesture.current = { kind: 'move', start: world, origins, key: `move:${++gestureCount}`, moved: false, clicked: additive ? '' : id };
    } else if (data.edge !== undefined) {
      state.select({ edges: [data.edge] });
      gesture.current = null;
    } else if (additive) gesture.current = { kind: 'marquee', start: world, keep: state.selection.nodes };
    else gesture.current = { kind: 'pan', start: screen, view: state.view, moved: false };
  };

  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const screen = screenPoint(event);
    const state = store.getState();
    if (!pointers.current.has(event.pointerId)) {
      const edge = (event.target as Element).closest<SVGElement>('[data-edge]')?.dataset.edge ?? null;
      if (edge !== hovered) setHovered(edge);
      return;
    }
    pointers.current.set(event.pointerId, screen);
    const current = gesture.current;
    if (!current) return;
    const world = toWorld(state.view, screen);
    switch (current.kind) {
      case 'pan': {
        const dx = screen.x - current.start.x;
        const dy = screen.y - current.start.y;
        if (!current.moved && Math.hypot(dx, dy) < CLICK_DISTANCE) return;
        current.moved = true;
        state.setView({ ...current.view, x: current.view.x + dx, y: current.view.y + dy });
        return;
      }
      case 'pinch':
        if (pointers.current.size === 2) state.setView(pinch(current.view, current.before, [...pointers.current.values()] as [Point, Point]));
        return;
      case 'move': {
        const dx = world.x - current.start.x;
        const dy = world.y - current.start.y;
        if (!current.moved && Math.hypot(dx, dy) * state.view.zoom < CLICK_DISTANCE) return;
        current.moved = true;
        state.placeNodes(new Map([...current.origins].map(([id, origin]) => [id, { x: snap(origin.x + dx), y: snap(origin.y + dy) }])), current.key);
        return;
      }
      case 'marquee': {
        const area = rectBetween(current.start, world);
        setMarquee(area);
        state.select({ nodes: [...current.keep, ...state.flow.nodes.filter((node) => overlaps(nodeRect(node), area)).map((node) => node.id)] });
        return;
      }
      case 'slider':
        slide(current.node, world);
        return;
      case 'wire':
        setDraft((previous) => previous && { ...previous, to: world, target: findTarget(state.flow, previous.from, world, PORT_REACH / state.view.zoom) });
    }
  };

  const finishWire = (wire: WireDraft, screen: Point, start: Point) => {
    const state = store.getState();
    const moved = Math.hypot(wire.to.x - start.x, wire.to.y - start.y) * state.view.zoom >= CLICK_DISTANCE;
    if (wire.target?.ok) {
      if (wire.moving) state.reconnect(wire.moving, wire.target.connection);
      else state.connect(wire.target.connection);
    } else if (!moved) {
      // A click on a port selects its wire, or the node.
      state.select(wire.moving ? { edges: [wire.moving] } : { nodes: [wire.from.node] });
    } else if (wire.target) state.say(wire.target.reason);
    else if (wire.moving) state.disconnect(wire.moving);
    else state.openPicker({ at: wire.to, screen, port: wire.from });
  };

  const onPointerEnd = (event: ReactPointerEvent<SVGSVGElement>) => {
    const cancelled = event.type === 'pointercancel';
    pointers.current.delete(event.pointerId);
    const current = gesture.current;
    if (current?.kind === 'pinch') {
      // One finger is still down: go on panning from here instead of jumping.
      const [rest] = pointers.current.values();
      gesture.current = rest ? { kind: 'pan', start: rest, view: store.getState().view, moved: true } : null;
      return;
    }
    gesture.current = null;
    const state = store.getState();
    if (current?.kind === 'wire' && draft && !cancelled) finishWire(draft, screenPoint(event), current.start);
    if (current?.kind === 'pan' && !current.moved && !cancelled) state.select({});
    if (current?.kind === 'move' && !current.moved && current.clicked && !cancelled) state.select({ nodes: [current.clicked] });
    if (current?.kind === 'slider' || (current?.kind === 'move' && !current.moved)) store.getState().reveal();
    setDraft(null);
    setMarquee(null);
    state.endMerge();
  };

  const onKeyDown = (event: KeyboardEvent<SVGSVGElement>) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const state = store.getState();
    const nodeId = (event.target as Element).closest<SVGElement>('[data-node]')?.dataset.node;
    const step = event.shiftKey ? 5 : 1;
    const arrows: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const arrow = arrows[event.key];
    if (arrow) {
      if (state.selection.nodes.size > 0) state.nudge(...arrow);
      else state.setView({ ...state.view, x: state.view.x - arrow[0] * GRID * 5, y: state.view.y - arrow[1] * GRID * 5 });
    } else if (event.key === 'Delete' || event.key === 'Backspace') state.removeSelection();
    else if (event.key === 'Escape') state.select({});
    else if ((event.key === 'Enter' || event.key === ' ') && nodeId) {
      state.select({ nodes: [nodeId] });
      requestAnimationFrame(() => document.getElementById('node-name')?.focus());
    } else return;
    event.preventDefault();
  };

  const open = useMemo(() => {
    if (!draft) return undefined;
    // Compare against the flow without the moving wire, so its old place counts as open.
    const base = draft.moving ? { ...flow, edges: flow.edges.filter((edge) => edge.id !== draft.moving) } : flow;
    return openPorts(base, draft.from);
  }, [draft?.from.node, draft?.from.port, draft?.from.side, draft?.moving, flow]);

  const dot = GRID * 3 * view.zoom;
  return (
    <div
      className="absolute inset-0"
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes(DRAG_TYPE)) event.preventDefault();
      }}
      onDrop={(event) => {
        const type = event.dataTransfer.getData(DRAG_TYPE);
        if (!isNodeType(type)) return;
        event.preventDefault();
        const world = toWorld(view, screenPoint(event));
        store.getState().addNode(type, { x: world.x - nodeSize({ type }).width / 2, y: world.y - 16 });
      }}
    >
      <svg
        ref={svg}
        className="canvas size-full touch-none select-none"
        role="application"
        aria-label="Flow canvas"
        aria-describedby="canvas-help"
        tabIndex={0}
        fontFamily={FONT}
        data-wiring={draft ? '' : undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onPointerLeave={() => setHovered(null)}
        onKeyDown={onKeyDown}
        onFocus={(event) => {
          const id = (event.target as SVGElement).dataset.node;
          // Tab moves the selection along. With a pointer, pointerdown has already set it.
          if (id && pointers.current.size === 0 && !selection.nodes.has(id)) {
            store.getState().select({ nodes: [id] });
            store.getState().reveal();
          }
        }}
        onDoubleClick={(event) => {
          // The canvas captured the pointer, so the event does not say what is under it.
          if (document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-node],[data-edge]')) return;
          const screen = screenPoint(event);
          store.getState().openPicker({ at: toWorld(view, screen), screen });
        }}
      >
        <defs>
          <pattern id="dots" width={dot} height={dot} x={view.x} y={view.y} patternUnits="userSpaceOnUse">
            <circle cx={dot / 2} cy={dot / 2} r={Math.max(0.6, view.zoom)} fill="var(--dot)" />
          </pattern>
        </defs>
        {view.zoom > 0.35 && <rect width="100%" height="100%" fill="url(#dots)" />}
        <g transform={`translate(${view.x} ${view.y}) scale(${view.zoom})`}>
          <FlowScene flow={flow} results={results} selection={selection} hiddenEdge={draft?.moving ?? null} openPorts={open} openSide={draft?.from.side === 'in' ? 'out' : 'in'} />
          {draft && <DraftWire draft={draft} />}
          {!draft && <WireLabels hovered={hovered} />}
          {marquee && <rect {...marquee} fill="var(--ink)" fillOpacity={0.06} stroke="var(--ink)" strokeWidth={1 / view.zoom} strokeDasharray={`${4 / view.zoom}`} />}
        </g>
      </svg>
      {draft?.target && !draft.target.ok && (
        <p className="pointer-events-none absolute z-20 max-w-64 rounded-md bg-ink px-2.5 py-1.5 text-sm text-panel" style={{ left: draft.to.x * view.zoom + view.x + 14, top: draft.to.y * view.zoom + view.y + 14 }}>
          {draft.target.reason}
        </p>
      )}
      <p id="canvas-help" className="sr-only">
        Tab moves between nodes, arrow keys move the selected node, Enter opens its settings, Delete removes it. Inputs can be connected in the settings panel.
      </p>
    </div>
  );
}

/** The wire that follows the pointer. It snaps to the port it would connect to. */
function DraftWire({ draft }: { draft: WireDraft }) {
  const flow = useFlow((state) => state.flow);
  const node = findNode(flow, draft.from.node);
  if (!node) return null;
  const { side, port } = draft.from;
  const type = (side === 'out' ? outputPort(node, port) : inputPort(node, port))?.type ?? 'table';
  const start = portPoint(node, side, port);
  const end = draft.target?.ok ? targetPoint(draft.target.connection) : draft.to;
  const [from, to] = side === 'out' ? [start, end] : [end, start];
  return (
    <g pointerEvents="none">
      <path d={wirePath(from, to)} fill="none" stroke={`var(--${type})`} strokeWidth={3} strokeLinecap="round" />
      <circle cx={end.x} cy={end.y} r={draft.target?.ok ? 9 : 4} fill={`var(--${type})`} />
    </g>
  );

  function targetPoint(connection: Connection): Point {
    const [id, portId] = side === 'out' ? [connection.target, connection.targetPort] : [connection.source, connection.sourcePort];
    const other = findNode(flow, id);
    return other ? portPoint(other, side === 'out' ? 'in' : 'out', portId) : draft.to;
  }
}

/** Says what flows through the wire under the pointer and through selected wires. */
function WireLabels({ hovered }: { hovered: string | null }) {
  const flow = useFlow((state) => state.flow);
  const results = useFlow((state) => state.results);
  const selected = useFlow((state) => state.selection.edges);
  return flow.edges.map((edge) => {
    const source = findNode(flow, edge.source);
    const target = findNode(flow, edge.target);
    const result = results.get(edge.source);
    const value = result?.status === 'ok' ? result.outputs[edge.sourcePort] : undefined;
    if ((edge.id !== hovered && !selected.has(edge.id)) || !source || !target) return null;
    const middle = wireMiddle(portPoint(source, 'out', edge.sourcePort), portPoint(target, 'in', edge.targetPort));
    const label = value ? describeValue(value).slice(0, 40) : 'No data';
    const width = textWidth(label, 12, 550) + 16;
    return (
      <g key={edge.id} pointerEvents="none" transform={`translate(${middle.x} ${middle.y})`}>
        <rect x={-width / 2} y={-11} width={width} height={22} rx={11} fill="var(--ink)" />
        <text textAnchor="middle" y={4} fontSize={12} fontWeight={550} fill="var(--panel)">
          {label}
        </text>
      </g>
    );
  });
}

const MAP = { width: 168, height: 104 };

export function MiniMap() {
  const store = useFlowStore();
  const nodes = useFlow((state) => state.flow.nodes);
  const selected = useFlow((state) => state.selection.nodes);
  const view = useFlow((state) => state.view);
  const screen = useFlow((state) => state.screen);
  const content = boundsOf(nodes.map(nodeRect));
  if (!content || screen.width === 0) return null;
  const visible: Rect = { ...toWorld(view, { x: 0, y: 0 }), width: screen.width / view.zoom, height: screen.height / view.zoom };
  const bounds = boundsOf([content, visible])!;
  const go = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.buttons !== 1) return;
    const matrix = event.currentTarget.getScreenCTM();
    if (!matrix) return;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    store.getState().setView({ ...view, x: screen.width / 2 - point.x * view.zoom, y: screen.height / 2 - point.y * view.zoom });
  };
  return (
    <svg
      {...MAP}
      viewBox={`${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}`}
      className="absolute right-3 bottom-3 hidden cursor-pointer rounded-md border border-line bg-panel lg:block"
      aria-hidden="true"
      onPointerDown={go}
    >
      {nodes.map((node) => (
        <rect key={node.id} {...nodeRect(node)} rx={20} fill={selected.has(node.id) ? 'var(--ink)' : 'var(--edge)'} />
      ))}
      <rect {...visible} fill="none" stroke="var(--ink)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

