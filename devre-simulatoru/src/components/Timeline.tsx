import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { findNode, inputPorts, isGate, labelOf, nodesInOrder, outputPorts } from '../engine/circuit';
import { levelWord, ON, readNumber, UNKNOWN, type Level } from '../engine/levels';
import type { Change, Simulator } from '../engine/simulator';
import { useLatch, useLatchStore } from '../state/context';
import { Icon } from './Icon';
import { useReasons } from './useReasons';

interface Signal {
  key: string;
  label: string;
  /** One net, or four of them that are read as a number. */
  nets: number[];
}

const ROW = 28;
const AXIS = 20;
const SCALES = [6, 12, 24];
const SPEEDS = [
  [2, 'Very slow'],
  [5, 'Slow'],
  [15, 'Medium'],
  [60, 'Fast'],
] as const;

export function Timeline() {
  const signals = useSignals();
  return (
    <section aria-label="Timing" className="flex h-full min-h-0 flex-col bg-panel max-md:overflow-y-auto">
      <Controls />
      <div className="flex min-h-0 flex-1 max-md:flex-none max-md:flex-col md:border-t md:border-line">
        {signals.length > 0 ? <Waves signals={signals} /> : <p className="flex-1 p-4 text-muted">Switches and lamps show up here as soon as the circuit has some.</p>}
        <Why />
      </div>
    </section>
  );
}

/** Inputs, outputs and whatever gates are selected, seen from the circuit on screen. */
function useSignals(): Signal[] {
  const design = useLatch((state) => state.design);
  const circuit = useLatch((state) => state.circuit());
  const path = useLatch((state) => state.path);
  const selected = useLatch((state) => state.selection.nodes);
  const { netlist } = useLatch((state) => state.simulator);
  // Numbers sum up what the other rows say, so they come first.
  const pins: Signal[] = nodesInOrder(circuit, 'digit').map((node) => ({
    key: node.id,
    label: labelOf(design, node),
    nets: inputPorts(design, node).map((port) => netlist.input(path, node.id, port)),
  }));
  for (const node of nodesInOrder(circuit, 'input', 'clock')) pins.push({ key: node.id, label: labelOf(design, node), nets: [netlist.output(path, node.id, 'out')] });
  for (const node of nodesInOrder(circuit, 'output')) pins.push({ key: node.id, label: labelOf(design, node), nets: [netlist.input(path, node.id, '0')] });
  for (const node of circuit.nodes) {
    if (!selected.has(node.id) || (!isGate(node.kind) && node.kind !== 'part')) continue;
    for (const port of outputPorts(design, node)) {
      const name = node.kind === 'part' ? findNode(design.circuits[node.part!]!, port)?.name : undefined;
      pins.push({ key: `${node.id}:${port}`, label: name ? `${labelOf(design, node)} ${name}` : labelOf(design, node), nets: [netlist.output(path, node.id, port)] });
    }
  }
  return pins;
}

function Controls() {
  const store = useLatchStore();
  useLatch((state) => state.version);
  const cursor = useLatch((state) => state.cursor);
  const running = useLatch((state) => state.running);
  const replaying = useLatch((state) => state.replaying);
  const speed = useLatch((state) => state.speed);
  const simulator = useLatch((state) => state.simulator);
  const { playPause, stepBack, stepForward, setSpeed, lookAt } = store.getState();
  const playing = cursor !== null ? replaying : running;
  const status = cursor !== null ? (replaying ? 'Replaying' : 'Looking back') : simulator.idle ? 'At rest' : running ? 'Running' : 'Paused';
  return (
    <div className="flex flex-wrap items-center gap-x-1 gap-y-1 px-2 py-1.5">
      <button
        type="button"
        className="btn btn-quiet btn-icon"
        aria-label="Step back"
        title="Previous change (,)"
        disabled={simulator.neighbour(cursor ?? simulator.now, -1) === null}
        onClick={stepBack}
      >
        <Icon name="back" />
      </button>
      <button type="button" className="btn btn-quiet btn-icon" aria-label={playing ? 'Pause' : 'Play'} title={`${playing ? 'Pause' : 'Play'} (P)`} onClick={playPause}>
        <Icon name={playing ? 'pause' : 'play'} />
      </button>
      <button type="button" className="btn btn-quiet btn-icon" aria-label="Step forward" title="Next change (.)" disabled={cursor === null && simulator.idle} onClick={stepForward}>
        <Icon name="forward" />
      </button>
      <label className="flex items-center">
        <span className="sr-only">Speed</span>
        <select className="field w-auto" value={speed} onChange={(event) => setSpeed(Number(event.target.value))}>
          {SPEEDS.map(([value, name]) => (
            <option key={value} value={value}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <p className="ml-2 tabular-nums">
        <span className={cursor !== null ? 'max-sm:sr-only' : ''}>{status}, </span>tick {cursor ?? simulator.now}
      </p>
      {cursor !== null && (
        <button type="button" className="btn ml-2 h-8" onClick={() => lookAt(null)}>
          Back to now
        </button>
      )}
    </div>
  );
}

function Waves({ signals }: { signals: Signal[] }) {
  const store = useLatchStore();
  const simulator = useLatch((state) => state.simulator);
  const version = useLatch((state) => state.version);
  const cursor = useLatch((state) => state.cursor);
  const question = useLatch((state) => state.question);
  const scroller = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(12);
  const [window_, setWindow] = useState({ left: 0, width: 0 });
  const [active, setActive] = useState(0);
  const asked = question ? signals.findIndex(({ nets }) => nets.includes(question.net)) : -1;
  const row = asked >= 0 && !signals[active]?.nets.includes(question!.net) ? asked : Math.min(active, signals.length - 1);
  const time = cursor ?? simulator.now;
  const ticks = simulator.now - simulator.start;
  const width = Math.max(window_.width, (ticks + 3) * scale);
  const x = (tick: number) => (tick - simulator.start) * scale;

  useEffect(() => {
    const element = scroller.current!;
    const observer = new ResizeObserver(() => setWindow({ left: element.scrollLeft, width: element.clientWidth }));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // Follow the present, and keep the cursor in sight while looking back.
  useLayoutEffect(() => {
    const element = scroller.current!;
    if (cursor === null) element.scrollLeft = element.scrollWidth;
    else {
      const at = (cursor - simulator.start) * scale;
      if (at < element.scrollLeft + 20 || at > element.scrollLeft + element.clientWidth - 40) element.scrollLeft = at - element.clientWidth / 2;
    }
  }, [cursor, version, scale, simulator, window_.width]);

  const ask = (index: number, tick: number) => {
    const signal = signals[index];
    setActive(Math.max(0, Math.min(index, signals.length - 1)));
    if (!signal) return store.getState().lookAt(tick);
    // For a number, the question is about the digit that changed last.
    const latest = signal.nets.map((net) => simulator.lastChange(net, tick)?.id ?? -1);
    const bit = latest.indexOf(Math.max(...latest));
    store.getState().lookAt(tick, { net: signal.nets[bit]!, label: signal.nets.length > 1 ? `${signal.label} (${2 ** bit})` : signal.label });
  };
  const onPointerDown = (event: PointerEvent<SVGSVGElement>) => {
    if (event.button !== 0) return;
    const box = event.currentTarget.getBoundingClientRect();
    ask(Math.floor((event.clientY - box.top - AXIS) / ROW), simulator.start + Math.floor((event.clientX - box.left) / scale));
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const { nets } = signals[row]!;
    if (event.key === 'ArrowUp') ask(Math.max(0, row - 1), time);
    else if (event.key === 'ArrowDown') ask(Math.min(signals.length - 1, row + 1), time);
    else if (event.key === 'ArrowLeft') {
      const times = nets.flatMap((net) => simulator.lastChange(net, time - 1)?.time ?? []);
      if (times.length > 0) ask(row, Math.max(...times));
    } else if (event.key === 'ArrowRight') {
      const times = nets.flatMap((net) => simulator.changesBetween(net, time, simulator.now)[0]?.time ?? []);
      if (times.length > 0) ask(row, Math.min(...times));
    } else if (event.key === 'Enter') ask(row, time);
    else if (event.key === 'Escape') store.getState().lookAt(null);
    else return;
    event.preventDefault();
  };

  // Right after another circuit was opened, the scroll position is still the old one.
  const from = Math.min(simulator.now, Math.max(simulator.start, simulator.start + Math.floor(window_.left / scale) - 1));
  const to = Math.min(simulator.now, simulator.start + Math.ceil((window_.left + window_.width) / scale) + 1);
  const gap = scale >= 12 ? 5 : 10;
  const marks: number[] = [];
  for (let tick = Math.ceil(from / gap) * gap; tick <= to; tick += gap) marks.push(tick);
  const height = AXIS + signals.length * ROW;

  return (
    <div className="relative flex min-h-0 min-w-0 flex-1 overflow-y-auto max-md:flex-none">
      <ul className="shrink-0 border-r border-line" style={{ paddingTop: AXIS, height }}>
        {signals.map((signal, i) => {
          const value = valueAt(simulator, signal, time);
          return (
            <li key={signal.key} style={{ height: ROW }} className={`flex max-w-36 items-center gap-2 pr-2 pl-3 ${i === row && question ? 'bg-sunken' : ''}`}>
              <span className="min-w-0 flex-1 truncate font-medium" title={signal.label}>
                {signal.label}
              </span>
              <span className={`w-3 text-center font-semibold tabular-nums ${value === '1' && signal.nets.length === 1 ? 'text-on' : 'text-muted'}`}>{value}</span>
            </li>
          );
        })}
      </ul>
      <div
        ref={scroller}
        className="min-w-0 flex-1 overflow-x-auto overflow-y-hidden"
        style={{ height: height + 14 }}
        onScroll={(event) => setWindow({ left: event.currentTarget.scrollLeft, width: event.currentTarget.clientWidth })}
      >
        <svg
          width={width}
          height={height}
          className="block cursor-pointer"
          role="application"
          aria-label={`Signals over time. ${signals[row]!.label} is ${valueAt(simulator, signals[row]!, time)} at tick ${time}. Up and down choose a signal, left and right go to its changes.`}
          tabIndex={0}
          onPointerDown={onPointerDown}
          onKeyDown={onKeyDown}
        >
          {signals.map((signal, i) => i === row && question && <rect key={signal.key} y={AXIS + i * ROW} width={width} height={ROW} fill="var(--sunken)" />)}
          {marks.map((tick) => (
            <g key={tick}>
              <path d={`M${x(tick)} ${AXIS}V${height}`} stroke="var(--line)" />
              <text x={x(tick)} y={14} textAnchor={tick === simulator.start ? 'start' : 'middle'} fontSize={12} fill="var(--muted)">
                {tick}
              </text>
            </g>
          ))}
          {signals.map((signal, i) => (
            <g key={signal.key} transform={`translate(0 ${AXIS + i * ROW})`}>
              {signal.nets.length > 1 ? (
                <NumberWave simulator={simulator} signal={signal} from={from} to={to} x={x} tail={scale * 0.6} />
              ) : (
                <Wave simulator={simulator} net={signal.nets[0]!} from={from} to={to} x={x} tail={scale * 0.6} />
              )}
            </g>
          ))}
          {cursor !== null && (
            <g pointerEvents="none">
              <rect x={x(cursor)} y={AXIS - 4} width={scale} height={height} fill="var(--cause)" opacity={0.16} />
              <path d={`M${x(cursor)} ${AXIS - 4}V${height}`} stroke="var(--cause)" strokeWidth={2} />
            </g>
          )}
        </svg>
      </div>
      <div className="sticky top-1 mr-1 flex h-8 shrink-0 self-start">
        <button type="button" className="btn btn-quiet btn-icon h-8 w-8" aria-label="Show more time" disabled={scale === SCALES[0]} onClick={() => setScale(SCALES[SCALES.indexOf(scale) - 1]!)}>
          <Icon name="minus" size={16} />
        </button>
        <button type="button" className="btn btn-quiet btn-icon h-8 w-8" aria-label="Show less time" disabled={scale === SCALES.at(-1)} onClick={() => setScale(SCALES[SCALES.indexOf(scale) + 1]!)}>
          <Icon name="plus" size={16} />
        </button>
      </div>
    </div>
  );
}

/** What a row reads at a tick: 0, 1, a number, or a question mark. */
function valueAt(simulator: Simulator, { nets }: Signal, time: number): string {
  const levels = nets.map((net) => simulator.levelAt(net, time));
  return (levels.length > 1 ? readNumber(levels) : levels[0] === UNKNOWN ? null : String(levels[0])) ?? '?';
}

interface WaveProps {
  simulator: Simulator;
  from: number;
  to: number;
  x: (tick: number) => number;
  /** How far the last level goes on after the present. */
  tail: number;
}

function NumberWave({ simulator, signal, from, to, x, tail }: WaveProps & { signal: Signal }) {
  const times = new Set(signal.nets.flatMap((net) => simulator.changesBetween(net, from, to).map((change: Change) => change.time)));
  const starts = [from, ...[...times].sort((a, b) => a - b)];
  return starts.map((start, i) => {
    const left = x(start);
    const right = i + 1 < starts.length ? x(starts[i + 1]!) : x(to) + tail;
    return (
      <g key={start}>
        <rect x={left} y={5} width={right - left} height={ROW - 10} fill="var(--panel)" stroke="var(--ink)" strokeWidth={1.5} />
        {right - left > 9 && (
          <text x={(left + right) / 2} y={ROW / 2 + 5} textAnchor="middle" fontSize={14} fontWeight={600} fill="var(--ink)">
            {valueAt(simulator, signal, start)}
          </text>
        )}
      </g>
    );
  });
}

function Wave({ simulator, net, from, to, x, tail }: WaveProps & { net: number }) {
  const changes = simulator.changesBetween(net, from, to);
  const spans: { start: number; end: number; level: Level }[] = [];
  let level = simulator.levelAt(net, from);
  let start = x(from);
  for (const change of changes) {
    spans.push({ start, end: x(change.time), level });
    start = x(change.time);
    level = change.level;
  }
  spans.push({ start, end: x(to) + tail, level });
  const high = 6;
  const low = ROW - 6;
  return spans.map((span, i) => {
    const before = spans[i - 1];
    const y = span.level === ON ? high : low;
    return (
      <g key={span.start} fill="none">
        {span.level === ON && <rect x={span.start} y={high} width={span.end - span.start} height={low - high} fill="var(--on-soft)" />}
        {span.level === UNKNOWN ? (
          <path d={`M${span.start} ${high}H${span.end}M${span.start} ${low}H${span.end}`} stroke="var(--off)" strokeWidth={1.5} strokeDasharray="4 3" />
        ) : (
          <path d={`M${span.start} ${y}H${span.end}`} stroke={span.level === ON ? 'var(--on)' : 'var(--off)'} strokeWidth={2.5} />
        )}
        {before && <path d={`M${span.start} ${high}V${low}`} stroke="var(--ink)" strokeWidth={1.5} />}
      </g>
    );
  });
}

const PAST = ['turned off', 'turned on', 'became unknown'] as const;

function Why() {
  const store = useLatchStore();
  const question = useLatch((state) => state.question);
  const cursor = useLatch((state) => state.cursor);
  const simulator = useLatch((state) => state.simulator);
  const reasons = useReasons();
  if (!question)
    return (
      <div className="shrink-0 p-3 text-muted max-md:border-t max-md:border-line md:w-72 md:border-l md:border-line">
        <p>Click a signal at any tick to see why it is on or off there.</p>
      </div>
    );
  const level = simulator.levelAt(question.net, question.time);
  return (
    <div className="p-3 max-md:border-t max-md:border-line md:min-h-0 md:w-72 md:shrink-0 md:overflow-y-auto md:border-l md:border-line" aria-live="polite">
      <div className="flex items-start gap-2">
        <h2 className="flex-1">
          Why is {question.label} {levelWord(level)} at tick {question.time}?
        </h2>
        <button type="button" className="btn btn-quiet btn-icon -mt-1 h-7 w-7" aria-label="Close" onClick={() => store.getState().lookAt(null)}>
          <Icon name="close" size={16} />
        </button>
      </div>
      {reasons.length === 0 ? (
        <p className="mt-1 text-muted">
          {question.net < 0
            ? 'Nothing is connected to it.'
            : level === UNKNOWN
              ? 'Nothing has decided it yet. Flip a switch that leads to it.'
              : 'It was already like this when the recording started.'}
        </p>
      ) : (
        <ol className="mt-1.5 -mx-1.5">
          {reasons.map((reason) => (
            <li key={reason.number}>
              <button
                type="button"
                className={`flex w-full items-baseline gap-2 rounded-md px-1.5 py-1 text-left hover:bg-sunken ${reason.time === cursor ? 'bg-cause-soft' : ''}`}
                onClick={() => store.getState().peek(reason.time)}
              >
                <span className="w-5 shrink-0 rounded-full bg-cause text-center text-[13px] leading-5 font-semibold text-panel">{reason.number}</span>
                <span className="flex-1">
                  {reason.label} {PAST[reason.level]}
                  {reason.steps > 1 && <span className="text-muted"> after {reason.steps} gates</span>}
                </span>
                <span className="text-muted tabular-nums">{reason.time}</span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
