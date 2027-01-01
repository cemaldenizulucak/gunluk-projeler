import { Board } from './board';
import { Assign, daysOf, Problem } from './model';
import { DAY } from './time';

export type Answer = { found: 'yes'; assign: Assign } | { found: 'no' } | { found: 'unknown' };
/** A group of shifts that cannot all be filled, and no smaller part of it has that problem. */
export interface Core {
  slots: string[];
  /** How many of them each trained person could take, if nothing else had to be filled. */
  reach: { person: string; most: number; why: Limit[] }[];
}
export type Limit =
  | { kind: 'off'; days: number[] }
  | { kind: 'busy' }
  | { kind: 'day' }
  | { kind: 'rest' }
  | { kind: 'hours' }
  | { kind: 'run' };

export interface Search {
  /** How many slots may stay open. */
  open?: number;
  /** A plan to try first. */
  hint?: Assign;
  /** Steps before giving up with "unknown". */
  nodes?: number;
}

/**
 * Complete search: fills the given slots next to the locked ones, or shows that it is impossible.
 * Every branch is first checked with a matching, which sees at once when people run out.
 */
export function fill(problem: Problem, wanted: number[], search: Search = {}): Answer {
  const { open = 0, hint = {}, nodes = 20_000 } = search;
  const board = new Board(problem);
  const { slots, people } = board;
  const n = people.length;
  const index = new Map(people.map((p, i) => [p.id, i]));
  const wish = slots.map((s) => index.get(hint[s.id]) ?? -1);
  const todo = wanted.filter((s) => board.holder[s] < 0);
  const shortest = Math.min(...slots.map((s) => s.end - s.start), DAY);
  const run = problem.rules.run;
  const mostDays = 7 - Math.floor(7 / (run + 1));
  let left = nodes;
  let gaveUp = false;

  /** Can enough of these slots get a person, looking only at days and at shifts per person? */
  const matchable = (rest: number[], options: number[][], budget: number): boolean => {
    const room = people.map((p, i) => {
      let used = 0;
      for (let d = 0; d < 7; d++) if (board.byDay[i * 7 + d] >= 0) used++;
      return Math.min(mostDays - used, Math.floor((p.max * 60 - board.minutes[i]) / shortest));
    });
    const onDay = new Int32Array(n * 7).fill(-1);
    const count = new Int32Array(n);
    let missed = 0;
    const seenDay = new Uint8Array(n * 7);
    const seenPerson = new Uint8Array(n);
    const place = (i: number): boolean => {
      const d = slots[rest[i]].day - problem.start;
      for (const p of options[i]) {
        const at = p * 7 + d;
        if (seenDay[at]) continue;
        seenDay[at] = 1;
        if (onDay[at] >= 0) {
          if (place(onDay[at])) {
            onDay[at] = i;
            return true;
          }
          continue;
        }
        if (count[p] < room[p]) {
          onDay[at] = i;
          count[p]++;
          return true;
        }
        if (seenPerson[p]) continue;
        seenPerson[p] = 1;
        for (let e = 0; e < 7; e++) {
          const other = onDay[p * 7 + e];
          if (other < 0 || !place(other)) continue;
          onDay[p * 7 + e] = -1;
          onDay[at] = i;
          return true;
        }
      }
      return false;
    };
    for (let i = 0; i < rest.length; i++) {
      seenDay.fill(0);
      seenPerson.fill(0);
      if (!place(i) && ++missed > budget) return false;
    }
    return true;
  };

  const go = (rest: number[], budget: number): boolean => {
    if (!rest.length) return true;
    if (left-- <= 0) {
      gaveUp = true;
      return false;
    }
    const options: number[][] = [];
    let least = 0;
    for (let i = 0; i < rest.length; i++) {
      const s = rest[i];
      // Slots of one group are the same, so their people are only tried in one order.
      let low = -1;
      let high = n;
      for (const t of wanted) {
        if (t === s || slots[t].group !== slots[s].group || slots[t].id in problem.locked) continue;
        const p = board.holder[t];
        if (p < 0) continue;
        if (t < s) low = Math.max(low, p);
        else high = Math.min(high, p);
      }
      const can: number[] = [];
      for (let p = low + 1; p < high; p++) if (board.can(p, s)) can.push(p);
      options.push(can);
      if (can.length < options[least].length) least = i;
    }
    if (!matchable(rest, options, budget)) return false;
    const s = rest[least];
    const others = rest.filter((_, i) => i !== least);
    const order = options[least].sort(
      (a, b) =>
        +(b === wish[s]) - +(a === wish[s]) ||
        people[b].max * 60 - board.minutes[b] - (people[a].max * 60 - board.minutes[a]),
    );
    for (const p of order) {
      board.put(p, s);
      if (go(others, budget)) return true;
      board.take(s);
      if (gaveUp) return false;
    }
    return budget > 0 && go(others, budget - 1);
  };

  if (go(todo, open)) return { found: 'yes', assign: board.assign() };
  return { found: gaveUp ? 'unknown' : 'no' };
}

/** Starts from one slot, adds what gets in its way until it breaks, then drops what is not needed. */
function coreAround(problem: Problem, seed: number, pool: number[], hint: Assign): number[] | null {
  const { slots } = problem;
  const near = [...pool].sort(
    (a, b) =>
      +(slots[b].skill === slots[seed].skill) - +(slots[a].skill === slots[seed].skill) ||
      Math.abs(slots[a].day - slots[seed].day) - Math.abs(slots[b].day - slots[seed].day),
  );
  let set = [seed];
  for (;;) {
    const answer = fill(problem, set, { hint });
    if (answer.found === 'unknown') return null;
    if (answer.found === 'no') break;
    const board = new Board(problem, answer.assign);
    const stuck = near.find((s) => {
      if (board.holder[s] >= 0) return false;
      const own = board.people.findIndex((p) => p.id === hint[slots[s].id]);
      const p =
        own >= 0 && board.can(own, s) ? own : board.people.findIndex((_, i) => board.can(i, s));
      if (p < 0) return true;
      board.put(p, s);
      return false;
    });
    if (stuck === undefined) return [];
    set.push(stuck);
  }
  for (const s of [...set].reverse()) {
    const smaller = set.filter((t) => t !== s);
    if (fill(problem, smaller).found === 'no') set = smaller;
  }
  return set.sort((a, b) => a - b);
}

/** The most slots of a set that one person could take alone. */
function most(problem: Problem, p: number, set: number[]): number {
  const board = new Board(problem);
  const go = (i: number): number => {
    if (i === set.length) return 0;
    let best = go(i + 1);
    if (best < set.length - i && board.holder[set[i]] < 0 && board.can(p, set[i])) {
      board.put(p, set[i]);
      best = Math.max(best, 1 + go(i + 1));
      board.take(set[i]);
    }
    return best;
  };
  return go(0);
}

function reachOf(problem: Problem, set: number[]): Core['reach'] {
  const { slots, people, rules } = problem;
  const skills = new Set(set.map((s) => slots[s].skill));
  return people.flatMap((person, p) => {
    if (!person.skills.some((k) => skills.has(k))) return [];
    const count = most(problem, p, set);
    const why: Limit[] = [];
    const mine = set.filter((s) => person.skills.includes(slots[s].skill));
    const away = [...new Set(mine.flatMap((s) => daysOf(slots[s])))].filter(
      (d) => person.days[d] === 'off',
    );
    if (away.length) why.push({ kind: 'off', days: away });
    const without = (change: Partial<Problem>) => most({ ...problem, ...change }, p, set) > count;
    const withMax = (max: number) => people.map((q, i) => (i === p ? { ...q, max } : q));
    if (Object.values(problem.locked).includes(person.id) && without({ locked: {} }))
      why.push({ kind: 'busy' });
    if (without({ rules: { ...rules, rest: 0 } })) why.push({ kind: 'rest' });
    if (without({ people: withMax(168) })) why.push({ kind: 'hours' });
    if (without({ rules: { ...rules, run: 14 } })) why.push({ kind: 'run' });
    const days = new Set(mine.map((s) => slots[s].day)).size;
    if (!why.length && mine.length > days) why.push({ kind: 'day' });
    return [{ person: person.id, most: count, why }];
  });
}

/** Separate groups that each leave at least one shift open. */
export function cores(problem: Problem, plan: Assign): Core[] {
  const { slots } = problem;
  const all = slots.map((_, i) => i).filter((i) => !(slots[i].id in problem.locked));
  const used = new Set<number>();
  const found: Core[] = [];
  for (const seed of all.filter((s) => !plan[slots[s].id])) {
    if (used.has(seed)) continue;
    const set = coreAround(
      problem,
      seed,
      all.filter((s) => !used.has(s)),
      plan,
    );
    if (!set) continue;
    if (!set.length) break;
    set.forEach((s) => used.add(s));
    found.push({ slots: set.map((s) => slots[s].id), reach: reachOf(problem, set) });
  }
  return found;
}
