import { toDay, toIso, WorkCalendar, type Iso } from './calendar';
import { patchTask, taskById, type Dates, type Link, type Plan, type Task } from './plan';

/** What holds a task at its start: the project start, its own "not before" date, or a link. */
export type Driver = { kind: 'start' } | { kind: 'date'; date: Iso } | { kind: 'link'; link: Link };

/** All positions are working-day indexes; a task covers the days from `start` up to `end`. */
export interface Slot {
  task: Task;
  start: number;
  end: number;
  /** Working days this task can slip without moving the project finish. */
  slack: number;
  /** Working days this task can slip without moving any other task. */
  freeSlack: number;
  critical: boolean;
  drivers: Driver[];
  /** First and last calendar day, as day numbers. A milestone has one date. */
  startDay: number;
  finishDay: number;
}

export interface Schedule {
  calendar: WorkCalendar;
  slots: Map<string, Slot>;
  start: number;
  finish: number;
  startDay: number;
  finishDay: number;
  critical: number;
}

/** A question to the plan: what if this task starts late, or takes longer? */
export interface Trial {
  id: string;
  kind: 'late' | 'longer';
  days: number;
}

/** Earliest start of the second task that this link allows. */
function linkFloor(link: Link, from: { start: number; end: number }, toDays: number): number {
  switch (link.type) {
    case 'FS':
      return from.end + link.lag;
    case 'SS':
      return from.start + link.lag;
    case 'FF':
      return from.end + link.lag - toDays;
    case 'SF':
      return from.start + link.lag - toDays;
  }
}

/** Tasks in an order in which every task comes after the ones it waits for. */
export function inOrder(plan: Pick<Plan, 'tasks' | 'links'>): Task[] {
  const waiting = new Map(plan.tasks.map((t) => [t.id, 0]));
  const after = new Map<string, Link[]>(plan.tasks.map((t) => [t.id, []]));
  for (const l of plan.links) {
    waiting.set(l.to, waiting.get(l.to)! + 1);
    after.get(l.from)!.push(l);
  }
  const byId = new Map(plan.tasks.map((t) => [t.id, t]));
  const order = plan.tasks.filter((t) => waiting.get(t.id) === 0);
  for (const task of order) {
    for (const l of after.get(task.id)!) {
      const left = waiting.get(l.to)! - 1;
      waiting.set(l.to, left);
      if (left === 0) order.push(byId.get(l.to)!);
    }
  }
  if (order.length < plan.tasks.length) throw new Error('The dependencies form a loop.');
  return order;
}

/** The critical path method: earliest dates forwards, latest dates backwards. */
export function schedule(plan: Plan, trial: Trial | null = null): Schedule {
  const calendar = new WorkCalendar(plan.workdays, plan.holidays);
  const projectStart = calendar.indexOf(toDay(plan.start));
  const into = new Map<string, Link[]>(plan.tasks.map((t) => [t.id, []]));
  const outOf = new Map<string, Link[]>(plan.tasks.map((t) => [t.id, []]));
  for (const l of plan.links) {
    into.get(l.to)!.push(l);
    outOf.get(l.from)!.push(l);
  }

  const order = inOrder(plan);
  const slots = new Map<string, Slot>();
  let finish = projectStart;

  for (const task of order) {
    const extra = trial?.id === task.id ? trial.days : 0;
    const floors: { at: number; driver: Driver }[] = [
      { at: projectStart, driver: { kind: 'start' } },
    ];
    if (task.notBefore) {
      // A milestone is reached at the end of its day, a task begins in the morning.
      const at = calendar.indexOf(toDay(task.notBefore)) + (task.days ? 0 : 1);
      floors.push({ at, driver: { kind: 'date', date: task.notBefore } });
    }
    for (const link of into.get(task.id)!) {
      const at = linkFloor(link, slots.get(link.from)!, task.days);
      floors.push({ at, driver: { kind: 'link', link } });
    }
    const earliest = Math.max(...floors.map((f) => f.at));
    const start = earliest + (trial?.kind === 'late' ? extra : 0);
    const end = start + task.days + (trial?.kind === 'longer' ? extra : 0);
    const held = floors.filter((f) => f.at === earliest);
    // The project start only explains a date when nothing more specific does.
    const drivers = held.length > 1 ? held.slice(held[0].driver.kind === 'start' ? 1 : 0) : held;
    finish = Math.max(finish, end);
    slots.set(task.id, {
      task,
      start,
      end,
      slack: 0,
      freeSlack: 0,
      critical: false,
      drivers: drivers.map((f) => f.driver),
      startDay: calendar.dayAt(end > start ? start : Math.max(start - 1, projectStart)),
      finishDay: calendar.dayAt(Math.max(end - 1, projectStart)),
    });
  }

  let critical = 0;
  for (const task of order.toReversed()) {
    const slot = slots.get(task.id)!;
    slot.slack = slot.freeSlack = finish - slot.end;
    for (const link of outOf.get(task.id)!) {
      const next = slots.get(link.to)!;
      const gap = next.start - linkFloor(link, slot, next.end - next.start);
      slot.freeSlack = Math.min(slot.freeSlack, gap);
      slot.slack = Math.min(slot.slack, gap + next.slack);
    }
    slot.critical = slot.slack === 0;
    if (slot.critical) critical++;
  }

  return {
    calendar,
    slots,
    start: projectStart,
    finish,
    startDay: calendar.dayAt(projectStart),
    finishDay: calendar.dayAt(Math.max(finish - 1, projectStart)),
    critical,
  };
}

/** True when the second task starts exactly when this link lets it. */
export function isTight(plan: Schedule, link: Link): boolean {
  const from = plan.slots.get(link.from)!;
  const to = plan.slots.get(link.to)!;
  return linkFloor(link, from, to.end - to.start) === to.start;
}

export interface Move {
  task: Task;
  /** Working days later at its start and at its end (negative: earlier). */
  start: number;
  end: number;
}

/** Tasks that sit elsewhere in the second schedule. Both must share one calendar. */
export function moves(before: Schedule, after: Schedule): Move[] {
  const list: Move[] = [];
  for (const [id, b] of after.slots) {
    const a = before.slots.get(id);
    if (!a || (a.start === b.start && a.end === b.end)) continue;
    list.push({ task: b.task, start: b.start - a.start, end: b.end - a.end });
  }
  return list;
}

/**
 * Drags a task to a day. When its dependencies already hold it at or after that day,
 * a date of its own would mean nothing, so the task simply follows them.
 */
export function moveTaskTo(plan: Plan, id: string, day: number): Plan {
  const free = patchTask(plan, id, { notBefore: null });
  const result = schedule(free);
  const slot = result.slots.get(id);
  if (!slot) return plan;
  const wanted = result.calendar.dayAt(result.calendar.indexOf(day));
  return wanted <= slot.startDay ? free : patchTask(plan, id, { notBefore: toIso(wanted) });
}

/** Changes the length of a task so that it ends on this day. A task keeps at least one day. */
export function finishTaskOn(plan: Plan, id: string, day: number, max: number): Plan {
  const { slots, calendar } = schedule(plan);
  const slot = slots.get(id);
  if (!slot || !slot.task.days) return plan;
  const days = calendar.indexOf(day + 1) - slot.start;
  return patchTask(plan, id, { days: Math.min(Math.max(days, 1), max) });
}

export function takeBaseline(plan: Plan): Plan {
  const baseline: Record<string, Dates> = {};
  for (const [id, s] of schedule(plan).slots) {
    baseline[id] = { start: toIso(s.startDay), finish: toIso(s.finishDay) };
  }
  return { ...plan, baseline };
}

/** Working days from one date to another; negative when the second one is earlier. */
export function workingDaysBetween(calendar: WorkCalendar, from: number, to: number): number {
  return calendar.indexOf(to + 1) - calendar.indexOf(from + 1);
}

export function latestBaselineDay(plan: Plan): number | null {
  if (!plan.baseline) return null;
  const days = Object.entries(plan.baseline)
    .filter(([id]) => taskById(plan, id))
    .map(([, d]) => toDay(d.finish));
  return days.length ? Math.max(...days) : null;
}
