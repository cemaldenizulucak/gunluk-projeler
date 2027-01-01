import { Board } from './board';
import { Assign, daysOf, isAway, Problem } from './model';

/** What a plan is judged by. An open shift outweighs everything else. */
const OPEN = 600;
const CHANGED = 45;
const RATHER = 14;
const HOURS = 0.25;
const NIGHTS = 3;
const WEEKENDS = 2.5;

/** Small seeded generator: the same week always gives the same plan. */
export function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Options {
  start?: Assign;
  /** Repair: the plan people already know. Every difference from it costs something. */
  keep?: Assign;
  steps?: number;
  heat?: number;
  seed?: number;
  onBetter?: (assign: Assign, step: number) => void;
}

/** Simulated annealing: give a shift to somebody, move whoever is in the way, keep it if it pays. */
export function optimise(problem: Problem, options: Options = {}): Assign {
  const { start = {}, keep, steps = 150_000, heat = 60, seed = 7, onBetter } = options;
  const board = new Board(problem);
  const { slots, people, holder } = board;
  const rand = random(seed);
  const pick = (n: number) => Math.floor(rand() * n);
  const fixed = slots.map((s) => s.id in problem.locked);
  const index = new Map(people.map((p, i) => [p.id, i]));

  for (let s = 0; s < slots.length; s++) {
    const p = index.get(start[slots[s].id]);
    if (p !== undefined && holder[s] < 0 && board.can(p, s)) board.put(p, s);
  }
  const free = slots.map((_, s) => s).filter((s) => !fixed[s]);
  if (!free.length || !people.length) return board.assign();

  const known = slots.map((s) => (keep ? (index.get(keep[s.id]) ?? -1) : -1));
  const able = slots.map((s) =>
    people.flatMap((p, i) => (p.skills.includes(s.skill) && !isAway(p, s) ? [i] : [])),
  );
  const past = people.map((p) => problem.past[p.id] ?? { nights: 0, weekends: 0 });
  const share = people.map((p) => Math.max(0.25, p.target / 36));

  const rather = people.flatMap((p) =>
    slots.map((s) => daysOf(s).some((d) => p.days[d] === 'rather')),
  );

  const costOfPerson = (p: number) => {
    let { nights, weekends } = past[p];
    let cost = 0;
    for (let d = 0; d < 7; d++) {
      const s = board.byDay[p * 7 + d];
      if (s < 0) continue;
      if (slots[s].night) nights++;
      if (slots[s].weekend) weekends++;
      if (rather[p * slots.length + s]) cost += RATHER;
    }
    const gap = board.minutes[p] / 60 - people[p].target;
    return (
      cost +
      HOURS * gap * gap +
      (NIGHTS * nights * nights) / share[p] +
      (WEEKENDS * weekends * weekends) / share[p]
    );
  };
  const costOfSlot = (s: number) =>
    holder[s] < 0 ? OPEN : known[s] >= 0 && known[s] !== holder[s] ? CHANGED : 0;

  const personCost = people.map((_, p) => costOfPerson(p));
  let cost =
    personCost.reduce((a, b) => a + b, 0) + slots.reduce((a, _, s) => a + costOfSlot(s), 0);
  let best = cost;
  let bestHolder = holder.slice();

  // One step is a list of slots with their old holders, so that it can be taken back.
  const touched: number[] = [];
  const before: number[] = [];
  const move = (s: number, p: number) => {
    touched.push(s);
    before.push(holder[s]);
    board.take(s);
    if (p >= 0) board.put(p, s);
  };
  const people2 = new Set<number>();

  for (let step = 0; step < steps; step++) {
    touched.length = before.length = 0;
    let s = free[pick(free.length)];
    if (rand() < 0.3) {
      const from = pick(free.length);
      for (let i = 0; i < free.length; i++) {
        const t = free[(from + i) % free.length];
        if (holder[t] < 0) {
          s = t;
          break;
        }
      }
    }
    if (!able[s].length) continue;
    const p = able[s][pick(able[s].length)];
    const old = holder[s];
    if (p === old) continue;
    const loose: number[] = [];
    if (old >= 0) move(s, -1);
    for (let tries = 0; tries < 3 && !board.can(p, s); tries++) {
      const d = slots[s].day - problem.start;
      // The same day first, then a neighbour, then anything that frees hours.
      const choice = [d, rand() < 0.5 ? d - 1 : d + 1, pick(7)][tries];
      const t = choice >= 0 && choice < 7 ? board.byDay[p * 7 + choice] : -1;
      if (t < 0 || fixed[t]) continue;
      move(t, -1);
      loose.push(t);
    }
    if (board.can(p, s)) {
      move(s, p);
      for (const t of loose) {
        if (old >= 0 && board.can(old, t)) {
          move(t, old);
          continue;
        }
        const from = pick(able[t].length);
        for (let i = 0; i < able[t].length; i++) {
          const q = able[t][(from + i) % able[t].length];
          if (q !== p && board.can(q, t)) {
            move(t, q);
            break;
          }
        }
      }
    }
    let delta = 0;
    people2.clear();
    const seen = new Set<number>();
    for (let i = 0; i < touched.length; i++) {
      const t = touched[i];
      if (before[i] >= 0) people2.add(before[i]);
      if (holder[t] >= 0) people2.add(holder[t]);
      if (seen.has(t)) continue;
      seen.add(t);
      const was = before[i];
      delta += costOfSlot(t) - (was < 0 ? OPEN : known[t] >= 0 && known[t] !== was ? CHANGED : 0);
    }
    for (const q of people2) delta += costOfPerson(q) - personCost[q];

    const t = heat * Math.pow(0.4 / heat, step / steps);
    if (delta <= 0 || rand() < Math.exp(-delta / t)) {
      cost += delta;
      for (const q of people2) personCost[q] = costOfPerson(q);
      if (cost < best - 1e-6) {
        best = cost;
        bestHolder = holder.slice();
        onBetter?.(board.assign(), step);
      }
    } else {
      // All off first, then back: two people may have swapped.
      for (const q of seen) board.take(q);
      for (const q of seen) {
        const was = before[touched.indexOf(q)];
        if (was >= 0) board.put(was, q);
      }
    }
  }
  const out: Assign = {};
  slots.forEach((s, j) => {
    if (bestHolder[j] >= 0) out[s.id] = people[bestHolder[j]].id;
  });
  return out;
}
