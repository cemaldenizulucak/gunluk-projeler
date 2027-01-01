import { Board } from './board';
import { Assign, Person, Problem } from './model';
import { optimise } from './optimise';
import { Core, cores, fill } from './prove';

export type Mode = 'fresh' | 'repair' | 'explain';
/** One change to the team that would fill another shift. */
export type Fix =
  { kind: 'off'; person: string; day: number } | { kind: 'hours'; person: string; max: number };
export interface Result {
  assign: Assign;
  open: number;
  /** No plan leaves fewer open than this. */
  atLeast: number;
  cores: Core[];
  fixes: Fix[];
}
export interface Job {
  problem: Problem;
  current: Assign;
  mode: Mode;
  steps?: number;
}
export type Progress = { assign?: Assign; stage?: string };

export const fixPerson = (p: Person, fix: Fix): Person => {
  if (fix.person !== p.id) return p;
  if (fix.kind === 'hours') return { ...p, max: fix.max };
  const days = { ...p.days };
  delete days[fix.day];
  return { ...p, days };
};

/** Tries every single change for the people in the cores and keeps those that help. */
function fixesFor(problem: Problem, found: Core[], plan: Assign, open: number): Fix[] {
  const { slots, people } = problem;
  const all = slots.map((_, i) => i);
  const tries = new Map<string, Fix>();
  for (const core of found) {
    const set = slots.filter((s) => core.slots.includes(s.id));
    const length = Math.min(...set.map((s) => (s.end - s.start) / 60));
    for (const { person, why } of core.reach) {
      const p = people.find((q) => q.id === person)!;
      for (const w of why) {
        if (w.kind === 'off')
          for (const day of w.days) tries.set(`${person}/${day}`, { kind: 'off', person, day });
        if (w.kind === 'hours')
          tries.set(person, { kind: 'hours', person, max: Math.ceil(p.max + length) });
      }
    }
  }
  return [...tries.values()].filter((fix) => {
    const changed = { ...problem, people: people.map((p) => fixPerson(p, fix)) };
    // The quick search nearly always finds the new plan. The complete one decides the rest.
    const quick = optimise(changed, { start: plan, steps: 20_000, heat: 12 });
    if (new Board(changed, quick).open.length < open) return true;
    return fill(changed, all, { open: open - 1, hint: plan, nodes: 1500 }).found === 'yes';
  });
}

/** Search for a good plan, then find out what the open shifts are open for. */
export function plan(job: Job, tell: (p: Progress) => void = () => undefined): Result {
  const { problem, current, mode, steps } = job;
  const keep = mode === 'repair' ? current : undefined;
  const onBetter = (assign: Assign) => tell({ assign });
  const openIn = (a: Assign) => new Board(problem, a).open.length;
  let assign = current;
  if (mode !== 'explain') {
    tell({ stage: mode === 'repair' ? 'Changing as little as possible' : 'Trying plans' });
    const runs = keep
      ? [30, 60].map((heat) => optimise(problem, { keep, start: keep, steps, heat, seed: heat }))
      : [optimise(problem, { steps, onBetter })];
    // Fewest open shifts first, then fewest changes.
    const score = (a: Assign) =>
      openIn(a) * 1000 + problem.slots.filter((s) => a[s.id] !== current[s.id]).length;
    assign = runs.reduce((a, b) => (score(b) < score(a) ? b : a));
  }
  let open = openIn(assign);
  if (!open) return { assign, open, atLeast: 0, cores: [], fixes: [] };

  tell({ stage: 'Looking for the reason' });
  const found = cores(problem, assign);
  let atLeast = found.length;
  const all = problem.slots.map((_, i) => i);
  while (atLeast < open) {
    const answer = fill(problem, all, { open: atLeast, hint: assign, nodes: 50_000 });
    if (answer.found === 'unknown') break;
    if (answer.found === 'no') {
      atLeast++;
      continue;
    }
    if (mode === 'explain') break;
    // The complete search found a fuller plan. Make it fair again without losing it.
    assign = optimise(problem, { keep, start: answer.assign, steps, heat: 12, onBetter });
    open = openIn(assign);
  }
  tell({ stage: 'Testing what would help' });
  return { assign, open, atLeast, cores: found, fixes: fixesFor(problem, found, assign, open) };
}
