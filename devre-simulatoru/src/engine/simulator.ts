import { isGate, type Gate } from './circuit';
import { decidingLevel, evaluate, OFF, ON, UNKNOWN, type Level } from './levels';
import type { Netlist } from './netlist';

export interface Change {
  id: number;
  time: number;
  net: number;
  level: Level;
  /** The change that made this one happen. Null for a switch, a clock and the first look at an edited circuit. */
  cause: number | null;
}

interface Scheduled {
  level: Level;
  cause: number | null;
}

const MAX_CHANGES = 20_000;
/** Quiet ticks between the last change and the next flip of a switch, so the two stay apart in the timing diagram. */
const GAP = 3;

/**
 * Event-driven simulation: only gates whose inputs changed are looked at, and each answers after its own delay.
 * All changes of one tick are applied together before any gate reads them, so the order of gates never matters.
 */
export class Simulator {
  now = 0;
  /** Oldest tick that can still be looked up. */
  start = 0;
  readonly levels: Level[];
  private readonly baseline: Level[];
  /** Level each net will have once everything scheduled has happened. */
  private readonly planned: Level[];
  private readonly agenda = new Map<number, Map<number, Scheduled>>();
  private readonly clocks: number[];
  private changes: Change[] = [];
  private firstChange = 0;
  private perNet: number[][];

  constructor(
    readonly netlist: Netlist,
    known?: ReadonlyMap<string, Level>,
  ) {
    const { nets } = netlist;
    this.levels = nets.map((net) => (net.kind === 'input' ? (net.on ? ON : OFF) : (known?.get(net.key) ?? (net.kind === 'clock' ? OFF : UNKNOWN))));
    this.planned = [...this.levels];
    this.perNet = nets.map(() => []);
    this.clocks = nets.flatMap((net, id) => (net.kind === 'clock' ? [id] : []));
    nets.forEach((_, id) => this.look(id, new Map()));
    // The first moments after switching on are not interesting. A circuit that never rests is cut off.
    this.run(500);
    this.baseline = [...this.levels];
    this.restart();
    for (const clock of this.clocks) this.schedule(nets[clock]!.half, clock, this.levels[clock] === ON ? OFF : ON, null);
  }

  /** Makes the present the new beginning of time and forgets what came before. */
  private restart() {
    const pending = [...this.agenda];
    this.agenda.clear();
    for (const [time, events] of pending) {
      for (const event of events.values()) event.cause = null;
      this.agenda.set(time - this.now, events);
    }
    this.now = 0;
    this.changes = [];
    this.firstChange = 0;
    this.perNet = this.netlist.nets.map(() => []);
  }

  get idle() {
    return this.agenda.size === 0;
  }

  /** Tick of the next event, or null when nothing is going to happen. */
  get next(): number | null {
    return this.idle ? null : Math.min(...this.agenda.keys());
  }

  /** Runs everything up to and including a tick. */
  advance(time: number) {
    for (let next = this.next; next !== null && next <= time; next = this.next) this.step();
    this.now = Math.max(this.now, time);
  }

  /** Runs until nothing is left to do, for at most this many ticks. */
  run(ticks: number): boolean {
    const end = this.now + ticks;
    for (let next = this.next; next !== null && next <= end; next = this.next) this.step();
    return this.idle;
  }

  /** Flips switches together. Returns the tick at which it happens. */
  set(switches: Iterable<[net: number, level: Level]>): number {
    const time = this.now + (this.idle && this.changes.length > 0 ? GAP : 1);
    for (const [net, level] of switches) if (this.planned[net] !== level) this.schedule(time, net, level, null);
    return time;
  }

  plannedLevel(net: number): Level {
    return this.planned[net] ?? UNKNOWN;
  }

  step() {
    const time = this.next;
    if (time === null) return;
    const events = this.agenda.get(time)!;
    this.agenda.delete(time);
    this.now = time;

    const changed = new Map<number, number>();
    for (const [net, { level, cause }] of events) {
      if (this.levels[net] !== level) {
        this.levels[net] = level;
        const change: Change = { id: this.firstChange + this.changes.length, time, net, level, cause };
        this.changes.push(change);
        this.perNet[net]!.push(change.id);
        changed.set(net, change.id);
      }
      const { kind, half } = this.netlist.nets[net]!;
      if (kind === 'clock') this.schedule(time + half, net, level === ON ? OFF : ON, null);
    }
    const readers = new Set<number>();
    for (const net of changed.keys()) for (const reader of this.netlist.nets[net]!.readers) readers.add(reader);
    for (const reader of readers) this.look(reader, changed);
    if (this.changes.length > MAX_CHANGES) this.forget(MAX_CHANGES / 2);
  }

  /** Lets a gate read its inputs and plans its answer. */
  private look(id: number, changed: ReadonlyMap<number, number>) {
    const { kind, sources, delay } = this.netlist.nets[id]!;
    if (!isGate(kind)) return;
    const level = evaluate(
      kind,
      sources.map((source) => this.levels[source] ?? UNKNOWN),
    );
    if (level !== this.planned[id]) this.schedule(this.now + delay, id, level, this.responsible(kind, sources, changed));
  }

  /** Several inputs can change in the same tick. The one at the deciding level is the reason; otherwise any of them. */
  private responsible(gate: Gate, sources: readonly number[], changed: ReadonlyMap<number, number>): number | null {
    const candidates = sources.filter((source) => changed.has(source));
    const deciding = decidingLevel(gate);
    const source = candidates.find((candidate) => this.levels[candidate] === deciding) ?? candidates[0];
    return source === undefined ? null : changed.get(source)!;
  }

  private schedule(time: number, net: number, level: Level, cause: number | null) {
    let events = this.agenda.get(time);
    if (!events) this.agenda.set(time, (events = new Map()));
    events.set(net, { level, cause });
    this.planned[net] = level;
  }

  private forget(count: number) {
    const gone = this.changes.splice(0, count);
    for (const change of gone) this.baseline[change.net] = change.level;
    this.firstChange += count;
    this.start = gone.at(-1)!.time;
    this.perNet = this.netlist.nets.map(() => []);
    for (const change of this.changes) this.perNet[change.net]!.push(change.id);
  }

  change(id: number): Change | null {
    return this.changes[id - this.firstChange] ?? null;
  }

  /** The latest change of a net at or before a tick. */
  lastChange(net: number, time: number): Change | null {
    const ids = this.perNet[net] ?? [];
    let low = 0;
    let high = ids.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (this.change(ids[middle]!)!.time <= time) low = middle + 1;
      else high = middle;
    }
    return low === 0 ? null : this.change(ids[low - 1]!);
  }

  levelAt(net: number, time: number): Level {
    if (net < 0) return UNKNOWN;
    return this.lastChange(net, time)?.level ?? this.baseline[net] ?? UNKNOWN;
  }

  /** Changes of a net after one tick and up to another, oldest first. */
  changesBetween(net: number, after: number, until: number): Change[] {
    const found: Change[] = [];
    for (let change = this.lastChange(net, until); change && change.time > after; change = this.lastChange(net, change.time - 1)) found.push(change);
    return found.reverse();
  }

  /** The closest tick with any change before or after a tick. */
  neighbour(time: number, direction: 1 | -1): number | null {
    if (direction === 1) return this.changes.find((change) => change.time > time)?.time ?? null;
    return this.changes.findLast((change) => change.time < time)?.time ?? null;
  }

  /** From the switch or clock that started it to the given change. */
  chain(id: number): Change[] {
    const steps: Change[] = [];
    for (let change = this.change(id); change; change = change.cause === null ? null : this.change(change.cause)) steps.push(change);
    return steps.reverse();
  }

  /** Levels by net key, to carry memory over to an edited circuit or the next visit. */
  snapshot(): Map<string, Level> {
    return new Map(this.netlist.nets.map((net, id) => [net.key, this.levels[id]!]));
  }
}
