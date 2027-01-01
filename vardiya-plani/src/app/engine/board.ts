import { Assign, daysOf, isAway, Person, Problem, Slot } from './model';
import { hours, shortDay } from './time';

/** Why somebody cannot take a shift. */
export type Block =
  | { kind: 'skill'; skill: string }
  | { kind: 'off'; day: number }
  | { kind: 'day'; slot: number }
  | { kind: 'rest'; minutes: number; rule: number; other: string; day: number; before: boolean }
  | { kind: 'hours'; would: number; max: number }
  | { kind: 'run'; days: number; max: number };

export function blockText(b: Block, slots: Slot[]): string {
  switch (b.kind) {
    case 'skill':
      return `Not trained for ${b.skill}`;
    case 'off':
      return `Away on ${shortDay(b.day)}`;
    case 'day':
      return `Works ${slots[b.slot].name} that day`;
    case 'rest': {
      const gap =
        b.minutes < 0 ? 'Overlaps' : b.minutes ? `Only ${hours(b.minutes)} h rest` : 'No rest';
      const join = b.minutes < 0 ? 'with' : b.before ? 'after' : 'before';
      return `${gap} ${join} ${shortDay(b.day).slice(0, 3)} ${b.other}`;
    }
    case 'hours':
      return `Would reach ${hours(b.would)} h, limit ${b.max} h`;
    case 'run':
      return `Would be ${b.days} days in a row, limit ${b.max}`;
  }
}

const FREE = -1;
const SPAN = 21;

/**
 * Who works when, as arrays, with the week before and after around it.
 * All rules are checked here and nowhere else: by the planner, by the proof and by the screen.
 */
export class Board {
  readonly slots: Slot[];
  readonly people: Person[];
  /** Person index per slot, or -1. */
  readonly holder: Int32Array;
  /** Slot index per person and day of this week, or -1. */
  readonly byDay: Int32Array;
  readonly minutes: Int32Array;
  private readonly from: Float64Array;
  private readonly to: Float64Array;
  private readonly names = new Map<number, string>();
  private readonly skilled: Uint8Array;
  private readonly off: Uint8Array;
  private readonly rest: number;
  private readonly first: number;

  constructor(
    readonly problem: Problem,
    fixed: Assign = problem.locked,
  ) {
    const { slots, people, start } = problem;
    this.slots = slots;
    this.people = people;
    this.rest = problem.rules.rest * 60;
    this.first = start - 7;
    this.holder = new Int32Array(slots.length).fill(FREE);
    this.byDay = new Int32Array(people.length * 7).fill(FREE);
    this.minutes = new Int32Array(people.length);
    this.from = new Float64Array(people.length * SPAN);
    this.to = new Float64Array(people.length * SPAN);
    this.skilled = new Uint8Array(people.length * slots.length);
    this.off = new Uint8Array(people.length * slots.length);
    people.forEach((p, i) => {
      slots.forEach((s, j) => (this.skilled[i * slots.length + j] = +p.skills.includes(s.skill)));
      slots.forEach((s, j) => (this.off[i * slots.length + j] = +isAway(p, s)));
      for (const o of problem.outside[p.id] ?? []) {
        const at = i * SPAN + o.day - this.first;
        this.from[at] = o.start;
        this.to[at] = o.end;
        this.names.set(at, o.name);
      }
    });
    this.load(fixed);
  }

  load(assign: Assign) {
    const index = new Map(this.people.map((p, i) => [p.id, i]));
    this.slots.forEach((s, j) => {
      const p = index.get(assign[s.id]);
      if (p !== undefined && this.holder[j] === FREE && this.slotOn(p, s.day) === FREE)
        this.put(p, j);
    });
  }

  slotOn(p: number, day: number) {
    return this.byDay[p * 7 + day - this.problem.start];
  }

  put(p: number, s: number) {
    const slot = this.slots[s];
    this.holder[s] = p;
    this.byDay[p * 7 + slot.day - this.problem.start] = s;
    this.minutes[p] += slot.end - slot.start;
    const at = p * SPAN + slot.day - this.first;
    this.from[at] = slot.start;
    this.to[at] = slot.end;
  }

  take(s: number) {
    const slot = this.slots[s];
    const p = this.holder[s];
    if (p === FREE) return;
    this.holder[s] = FREE;
    this.byDay[p * 7 + slot.day - this.problem.start] = FREE;
    this.minutes[p] -= slot.end - slot.start;
    this.to[p * SPAN + slot.day - this.first] = 0;
  }

  can = (p: number, s: number) => this.check(p, s, null);

  /** Every rule that stops this person from taking this slot. */
  blocks(p: number, s: number): Block[] {
    const out: Block[] = [];
    this.check(p, s, out);
    return out;
  }

  /** Without a list this stops at the first problem, which is what the planner needs. */
  private check(p: number, s: number, out: Block[] | null): boolean {
    const slot = this.slots[s];
    const d = slot.day - this.problem.start;
    if (!this.skilled[p * this.slots.length + s]) {
      if (!out) return false;
      out.push({ kind: 'skill', skill: slot.skill });
    }
    if (this.off[p * this.slots.length + s]) {
      if (!out) return false;
      for (const day of daysOf(slot))
        if (this.people[p].days[day] === 'off') out.push({ kind: 'off', day });
    }
    const same = this.byDay[p * 7 + d];
    if (same !== FREE && same !== s) {
      if (!out) return false;
      out.push({ kind: 'day', slot: same });
    }
    const at = p * SPAN + slot.day - this.first;
    for (const k of [at - 2, at - 1, at + 1, at + 2]) {
      if (!this.to[k]) continue;
      const gap = k < at ? slot.start - this.to[k] : this.from[k] - slot.end;
      if (gap >= this.rest) continue;
      if (!out) return false;
      const day = (k % SPAN) + this.first;
      const inWeek = this.byDay[p * 7 + day - this.problem.start];
      const mine = day >= this.problem.start && day < this.problem.start + 7;
      const other = mine ? this.slots[inWeek].name : this.names.get(k)!;
      out.push({
        kind: 'rest',
        minutes: gap,
        rule: this.rest,
        other,
        day,
        before: k < at,
      });
    }
    const own = same === FREE ? 0 : this.slots[same].end - this.slots[same].start;
    const would = this.minutes[p] - own + slot.end - slot.start;
    if (would > this.people[p].max * 60) {
      if (!out) return false;
      out.push({ kind: 'hours', would, max: this.people[p].max });
    }
    let run = 1;
    const low = p * SPAN;
    for (let k = at - 1; k >= low && this.to[k]; k--) run++;
    for (let k = at + 1; k < low + SPAN && this.to[k]; k++) run++;
    if (run > this.problem.rules.run) {
      if (!out) return false;
      out.push({ kind: 'run', days: run, max: this.problem.rules.run });
    }
    return !out?.length;
  }

  /** Slots whose holder breaks a rule, with the reasons. */
  broken(): Map<string, Block[]> {
    const map = new Map<string, Block[]>();
    this.slots.forEach((s, j) => {
      const p = this.holder[j];
      if (p === FREE) return;
      const why = this.blocks(p, j);
      if (why.length) map.set(s.id, why);
    });
    return map;
  }

  assign(): Assign {
    const out: Assign = {};
    this.slots.forEach((s, j) => {
      if (this.holder[j] !== FREE) out[s.id] = this.people[this.holder[j]].id;
    });
    return out;
  }

  get open(): number[] {
    return [...this.holder.keys()].filter((s) => this.holder[s] === FREE);
  }
}
