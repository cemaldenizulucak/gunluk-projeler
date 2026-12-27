import { computed, effect, Injectable, signal } from '@angular/core';
import { toDay } from './engine/calendar';
import {
  emptyPlan,
  insertTask,
  linkProblem,
  MAX_DAYS,
  MAX_TASKS,
  patchTask,
  phases,
  readPlan,
  removeTask,
  shiftTask,
  taskById,
  type Plan,
  type Task,
} from './engine/plan';
import { samplePlan } from './engine/sample';
import {
  latestBaselineDay,
  moves,
  moveTaskTo,
  schedule,
  workingDaysBetween,
  type Trial,
} from './engine/schedule';
import type { Zoom } from './engine/timeline';
import { explain, isoToday, localToday, shortDate } from './format';

export const KEYS = { plan: 'slackline:plan', theme: 'slackline:theme' } as const;

export type Row =
  { kind: 'phase'; name: string; tasks: Task[]; open: boolean } | { kind: 'task'; task: Task };

const HISTORY = 100;
/** Changes with the same key that follow each other this quickly are one undo step. */
const SAME_STEP_MS = 900;

function load(): { plan: Plan; problem: string } {
  try {
    const raw = localStorage.getItem(KEYS.plan);
    if (raw) return { plan: readPlan(JSON.parse(raw)), problem: '' };
  } catch {
    return {
      plan: samplePlan(localToday()),
      problem: 'The saved plan could not be read, so this is the example plan.',
    };
  }
  return { plan: samplePlan(localToday()), problem: '' };
}

@Injectable({ providedIn: 'root' })
export class PlanStore {
  private readonly loaded = load();
  private readonly state = signal(this.loaded.plan);
  private readonly past = signal<Plan[]>([]);
  private readonly future = signal<Plan[]>([]);
  private lastStep = { key: '', at: 0 };

  readonly plan = this.state.asReadonly();
  readonly canUndo = computed(() => this.past().length > 0);
  readonly canRedo = computed(() => this.future().length > 0);

  /** The plan under the pointer while something is dragged. */
  readonly preview = signal<Plan | null>(null);
  readonly trial = signal<Trial | null>(null);
  readonly selectedId = signal<string | null>(null);
  readonly closed = signal<ReadonlySet<string>>(new Set());
  readonly zoom = signal<Zoom>('fit');
  readonly message = signal(this.loaded.problem);
  readonly saveFailed = signal(false);

  readonly selected = computed(() => taskById(this.plan(), this.selectedId()) ?? null);
  readonly shownPlan = computed(() => this.preview() ?? this.plan());
  /** The plan as it is saved … */
  readonly saved = computed(() => schedule(this.plan()));
  /** … and as it would be, with the drag or the "what if" that is going on. */
  readonly shown = computed(() => {
    const preview = this.preview();
    if (preview) return schedule(preview);
    const trial = this.trial();
    return trial ? schedule(this.plan(), trial) : this.saved();
  });
  readonly comparing = computed(() => this.shown() !== this.saved());
  readonly moved = computed(() => (this.comparing() ? moves(this.saved(), this.shown()) : []));
  readonly finishShift = computed(() => this.shown().finish - this.saved().finish);

  /** Working days left until the target date; negative when the plan ends after it. */
  readonly targetMargin = computed(() => {
    const { target } = this.plan();
    const { calendar, finishDay } = this.shown();
    return target ? workingDaysBetween(calendar, finishDay, toDay(target)) : null;
  });
  readonly baselineShift = computed(() => {
    const day = latestBaselineDay(this.plan());
    const { calendar, finishDay } = this.shown();
    return day === null ? null : workingDaysBetween(calendar, day, finishDay);
  });

  readonly rows = computed(() => {
    const groups = phases(this.plan().tasks);
    const rows: Row[] = [];
    for (const { name, tasks } of groups) {
      const open = !this.closed().has(name);
      if (name || groups.length > 1) rows.push({ kind: 'phase', name, tasks, open });
      if (open) rows.push(...tasks.map((task) => ({ kind: 'task', task }) as const));
    }
    return rows;
  });

  constructor() {
    effect(() => {
      try {
        localStorage.setItem(KEYS.plan, JSON.stringify(this.plan()));
        this.saveFailed.set(false);
      } catch {
        this.saveFailed.set(true);
      }
    });
  }

  /** Every change goes through here, so every change can be undone. */
  commit(plan: Plan, key = '') {
    const before = this.plan();
    if (plan === before) return;
    const now = Date.now();
    const sameStep = key && key === this.lastStep.key && now - this.lastStep.at < SAME_STEP_MS;
    this.lastStep = { key, at: now };
    if (!sameStep) this.past.update((p) => [...p, before].slice(-HISTORY));
    this.future.set([]);
    this.show(plan);
  }

  undo() {
    const plan = this.past().at(-1);
    if (!plan) return;
    this.past.update((p) => p.slice(0, -1));
    this.future.update((f) => [...f, this.plan()]);
    this.show(plan);
    this.message.set('Undone.');
  }

  redo() {
    const plan = this.future().at(-1);
    if (!plan) return;
    this.future.update((f) => f.slice(0, -1));
    this.past.update((p) => [...p, this.plan()]);
    this.show(plan);
    this.message.set('Done again.');
  }

  private show(plan: Plan) {
    this.preview.set(null);
    this.trial.set(null);
    this.state.set(plan);
    if (!taskById(plan, this.selectedId())) this.selectedId.set(null);
  }

  select(id: string | null) {
    if (id === this.selectedId()) return;
    this.selectedId.set(id);
    this.trial.set(null);
  }

  togglePhase(name: string) {
    const closed = new Set(this.closed());
    if (!closed.delete(name)) closed.add(name);
    this.closed.set(closed);
  }

  addTask() {
    const plan = this.plan();
    if (plan.tasks.length >= MAX_TASKS) {
      this.message.set(`A plan can hold ${MAX_TASKS} tasks.`);
      return;
    }
    const near = this.selected() ?? plan.tasks.at(-1);
    const id = crypto.randomUUID();
    const task: Task = {
      id,
      name: 'New task',
      phase: near?.phase ?? '',
      days: 5,
      notBefore: null,
      progress: 0,
    };
    this.commit(insertTask(plan, task, near?.id ?? null));
    if (this.closed().has(task.phase)) this.togglePhase(task.phase);
    this.select(id);
    this.message.set('');
  }

  patch(id: string, patch: Partial<Omit<Task, 'id'>>) {
    this.commit(patchTask(this.plan(), id, patch));
  }

  remove(id: string) {
    const name = taskById(this.plan(), id)?.name;
    this.commit(removeTask(this.plan(), id));
    this.message.set(`“${name}” deleted. The tasks around it stay linked.`);
  }

  shift(id: string, by: 1 | -1) {
    this.commit(shiftTask(this.plan(), id, by));
  }

  addLink(from: string, to: string): boolean {
    const plan = this.plan();
    const problem = linkProblem(plan, from, to);
    if (problem) {
      this.message.set(problem);
      return false;
    }
    this.commit({ ...plan, links: [...plan.links, { from, to, type: 'FS', lag: 0 }] });
    this.message.set(
      `“${taskById(plan, to)?.name}” now waits for “${taskById(plan, from)?.name}”.`,
    );
    return true;
  }

  /** Ends a move, and says what holds the task when it cannot go where it was put. */
  moveTo(id: string, day: number, key = '') {
    const plan = moveTaskTo(this.plan(), id, day);
    const slot = schedule(plan).slots.get(id);
    if (!slot) return;
    this.commit(plan, key);
    const { calendar } = this.saved();
    const held = calendar.dayAt(calendar.indexOf(day)) < slot.startDay;
    this.message.set(
      held
        ? `${slot.task.name}: ${shortDate(slot.startDay)} is the earliest. ${explain(plan, slot.drivers, !slot.task.days)}`
        : `${slot.task.name}: ${shortDate(slot.startDay)} to ${shortDate(slot.finishDay)}.`,
    );
  }

  /** Moves a task by working days, for the arrow keys. */
  nudge(id: string, by: 1 | -1) {
    const { slots, calendar } = this.saved();
    const slot = slots.get(id);
    if (!slot) return;
    this.moveTo(id, calendar.dayAt(calendar.indexOf(slot.startDay) + by), `move ${id}`);
  }

  stretch(id: string, by: 1 | -1) {
    const task = taskById(this.plan(), id);
    if (!task?.days) return;
    const days = Math.min(Math.max(task.days + by, 1), MAX_DAYS);
    if (days === task.days) return;
    this.commit(patchTask(this.plan(), id, { days }), `stretch ${id}`);
    const slot = this.saved().slots.get(id)!;
    this.message.set(`${task.name}: ${days} days, to ${shortDate(slot.finishDay)}.`);
  }

  open(text: string) {
    let plan: Plan;
    try {
      plan = readPlan(JSON.parse(text));
    } catch (e) {
      this.message.set(
        e instanceof SyntaxError ? 'This file is not a Slackline plan.' : (e as Error).message,
      );
      return;
    }
    this.commit(plan);
    this.closed.set(new Set());
    this.message.set(`“${plan.name}” opened.`);
  }

  startEmpty() {
    this.commit(emptyPlan(isoToday()));
    this.closed.set(new Set());
    this.message.set('Empty plan. Undo brings the last one back.');
  }

  openSample() {
    this.commit(samplePlan(localToday()));
    this.message.set('');
  }
}
