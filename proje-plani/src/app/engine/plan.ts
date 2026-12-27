import { isIso, LONGEST_HOLIDAY, toDay, type Holiday, type Iso } from './calendar';

/** Which end of the first task holds which end of the second one. */
export type LinkType = 'FS' | 'SS' | 'FF' | 'SF';
export const LINK_TYPES: readonly LinkType[] = ['FS', 'SS', 'FF', 'SF'];

export interface Task {
  id: string;
  name: string;
  phase: string;
  /** Working days. 0 makes it a milestone. */
  days: number;
  notBefore: Iso | null;
  /** 0 to 100 */
  progress: number;
}

export interface Link {
  from: string;
  to: string;
  type: LinkType;
  /** Working days to wait; negative lets the two overlap. */
  lag: number;
}

export interface Dates {
  start: Iso;
  finish: Iso;
}

export interface Plan {
  name: string;
  start: Iso;
  target: Iso | null;
  /** Monday first */
  workdays: boolean[];
  holidays: Holiday[];
  tasks: Task[];
  links: Link[];
  baseline: Record<string, Dates> | null;
  /** True while the plan is still the invented example. */
  sample: boolean;
}

export const MAX_DAYS = 999;
export const MAX_LAG = 250;
export const MAX_TASKS = 1000;

export function emptyPlan(start: Iso): Plan {
  return {
    name: 'New plan',
    start,
    target: null,
    workdays: [true, true, true, true, true, false, false],
    holidays: [],
    tasks: [],
    links: [],
    baseline: null,
    sample: false,
  };
}

export const taskById = (plan: Plan, id: string | null) => plan.tasks.find((t) => t.id === id);

/** Tasks from `from` to `to` along the links, or null when there is no way. */
export function findPath(links: readonly Link[], from: string, to: string): string[] | null {
  const next = new Map<string, string[]>();
  for (const l of links) next.set(l.from, [...(next.get(l.from) ?? []), l.to]);
  const cameFrom = new Map<string, string | null>([[from, null]]);
  const queue = [from];
  for (const id of queue) {
    if (id === to) {
      const path: string[] = [];
      for (let at: string | null = to; at !== null; at = cameFrom.get(at) ?? null) path.unshift(at);
      return path;
    }
    for (const n of next.get(id) ?? []) {
      if (cameFrom.has(n)) continue;
      cameFrom.set(n, id);
      queue.push(n);
    }
  }
  return null;
}

/** Why this link cannot be added, or null when it can. */
export function linkProblem(plan: Plan, from: string, to: string): string | null {
  const name = (id: string) => taskById(plan, id)?.name ?? '?';
  if (from === to) return 'A task cannot wait for itself.';
  if (plan.links.some((l) => l.from === from && l.to === to)) {
    return `“${name(to)}” already waits for “${name(from)}”.`;
  }
  const loop = findPath(plan.links, to, from);
  return loop ? `That would make a loop: ${[...loop, to].map(name).join(' → ')}.` : null;
}

export function patchTask(plan: Plan, id: string, patch: Partial<Omit<Task, 'id'>>): Plan {
  return { ...plan, tasks: plan.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)) };
}

export function insertTask(plan: Plan, task: Task, afterId: string | null): Plan {
  const at = plan.tasks.findIndex((t) => t.id === afterId);
  return { ...plan, tasks: plan.tasks.toSpliced(at < 0 ? plan.tasks.length : at + 1, 0, task) };
}

/** Removes a task and joins its neighbours, so the rest of the chain keeps its order. */
export function removeTask(plan: Plan, id: string): Plan {
  const links = plan.links.filter((l) => l.from !== id && l.to !== id);
  for (const a of plan.links.filter((l) => l.to === id && l.type === 'FS')) {
    for (const b of plan.links.filter((l) => l.from === id && l.type === 'FS')) {
      if (links.some((l) => l.from === a.from && l.to === b.to)) continue;
      links.push({ from: a.from, to: b.to, type: 'FS', lag: 0 });
    }
  }
  return { ...plan, tasks: plan.tasks.filter((t) => t.id !== id), links };
}

/** Moves a task one row up or down inside its phase. */
export function shiftTask(plan: Plan, id: string, by: 1 | -1): Plan {
  const from = plan.tasks.findIndex((t) => t.id === id);
  if (from < 0) return plan;
  let to = from + by;
  while (plan.tasks[to] && plan.tasks[to].phase !== plan.tasks[from].phase) to += by;
  if (!plan.tasks[to]) return plan;
  const tasks = [...plan.tasks];
  [tasks[from], tasks[to]] = [tasks[to], tasks[from]];
  return { ...plan, tasks };
}

export function patchLink(plan: Plan, link: Link, patch: Partial<Pick<Link, 'type' | 'lag'>>) {
  const same = (l: Link) => l.from === link.from && l.to === link.to;
  return { ...plan, links: plan.links.map((l) => (same(l) ? { ...l, ...patch } : l)) };
}

export function removeLink(plan: Plan, link: Link): Plan {
  return { ...plan, links: plan.links.filter((l) => l.from !== link.from || l.to !== link.to) };
}

/** Tasks grouped by phase, phases in the order in which they first appear. */
export function phases(tasks: readonly Task[]): { name: string; tasks: Task[] }[] {
  const groups = new Map<string, Task[]>();
  for (const t of tasks) {
    const group = groups.get(t.phase);
    if (group) group.push(t);
    else groups.set(t.phase, [t]);
  }
  return [...groups].map(([name, list]) => ({ name, tasks: list }));
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isInt = (v: unknown, min: number, max: number): v is number =>
  Number.isInteger(v) && (v as number) >= min && (v as number) <= max;
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** Reads a plan from a file or from storage without trusting it. Throws with a readable reason. */
export function readPlan(data: unknown): Plan {
  if (!isRecord(data) || !Array.isArray(data['tasks']) || !Array.isArray(data['links'])) {
    throw new Error('This file is not a Slackline plan.');
  }
  if (!isIso(data['start'])) throw new Error('The plan has no valid start date.');
  if (data['tasks'].length > MAX_TASKS) throw new Error(`A plan can hold ${MAX_TASKS} tasks.`);

  const ids = new Set<string>();
  const tasks = data['tasks'].map((raw: unknown, i): Task => {
    const t = isRecord(raw) ? raw : {};
    const id = text(t['id'], 80);
    const name = text(t['name'], 120);
    const label = `Task ${i + 1}${name ? ` (“${name}”)` : ''}`;
    if (!id || !name) throw new Error(`${label} has no id or no name.`);
    if (ids.has(id)) throw new Error(`${label} uses an id twice.`);
    if (!isInt(t['days'], 0, MAX_DAYS)) {
      throw new Error(`${label} needs a length of 0 to ${MAX_DAYS} whole days.`);
    }
    if (t['notBefore'] != null && !isIso(t['notBefore'])) {
      throw new Error(`${label} has an invalid date.`);
    }
    ids.add(id);
    return {
      id,
      name,
      phase: text(t['phase'], 60),
      days: t['days'],
      notBefore: t['notBefore'] ?? null,
      progress: isInt(t['progress'], 0, 100) ? t['progress'] : 0,
    };
  });

  const plan: Plan = {
    ...emptyPlan(data['start']),
    name: text(data['name'], 80) || 'Untitled plan',
    target: isIso(data['target']) ? data['target'] : null,
    tasks,
    sample: data['sample'] === true,
  };

  for (const raw of data['links'] as unknown[]) {
    const l = isRecord(raw) ? raw : {};
    const from = text(l['from'], 80);
    const to = text(l['to'], 80);
    const type = LINK_TYPES.find((x) => x === l['type']);
    if (!ids.has(from) || !ids.has(to) || !type || !isInt(l['lag'], -MAX_LAG, MAX_LAG)) {
      throw new Error('A dependency in this file is incomplete or points to a missing task.');
    }
    const problem = linkProblem(plan, from, to);
    if (problem) throw new Error(problem);
    plan.links.push({ from, to, type, lag: l['lag'] });
  }

  const week = data['workdays'];
  if (Array.isArray(week) && week.length === 7 && week.some((d) => d === true)) {
    plan.workdays = week.map((d) => d === true);
  }
  if (Array.isArray(data['holidays'])) {
    for (const h of data['holidays'] as unknown[]) {
      if (!isRecord(h) || !isIso(h['from']) || !isIso(h['to'])) continue;
      const holiday = { from: h['from'], to: h['to'], name: text(h['name'], 60) };
      if (!holidayProblem(holiday)) plan.holidays.push(holiday);
    }
  }
  if (isRecord(data['baseline'])) {
    const baseline: Record<string, Dates> = {};
    for (const [id, d] of Object.entries(data['baseline'])) {
      if (ids.has(id) && isRecord(d) && isIso(d['start']) && isIso(d['finish'])) {
        baseline[id] = { start: d['start'], finish: d['finish'] };
      }
    }
    if (Object.keys(baseline).length) plan.baseline = baseline;
  }
  return plan;
}

export function holidayProblem(h: Pick<Holiday, 'from' | 'to'>): string | null {
  if (!isIso(h.from) || !isIso(h.to)) return 'Choose a first and a last day.';
  if (h.to < h.from) return 'The last day is before the first day.';
  if (toDay(h.to) - toDay(h.from) >= LONGEST_HOLIDAY) return 'Days off can last one year at most.';
  return null;
}
