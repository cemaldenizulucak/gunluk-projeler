import {
  afterNextRender,
  afterRenderEffect,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toDay } from '../engine/calendar';
import { linkProblem, MAX_DAYS, type Plan, type Task } from '../engine/plan';
import { route, type Box } from '../engine/route';
import { finishTaskOn, isTight, moveTaskTo, type Slot } from '../engine/schedule';
import { DAY_WIDTH, daysOff, header, unit } from '../engine/timeline';
import { localToday, shortDate, signed, workingDays } from '../format';
import { PlanStore, type Row } from '../plan-store';

const ROW = 36;
const BAR = 18;
const HEADER = 48;
/** The pointer has to travel this far before a click becomes a drag. */
const THRESHOLD = 4;
/** Days shown before the project start */
const LEAD = 3;

type DragKind = 'move' | 'resize' | 'link';
interface Drag {
  kind: DragKind;
  id: string;
  pointer: number;
  x: number;
  y: number;
  scroll: number;
  active: boolean;
}

@Component({
  selector: 'app-gantt-chart',
  templateUrl: './gantt-chart.html',
  host: {
    class: 'block min-h-0 min-w-0',
    '(document:pointermove)': 'dragTo($event)',
    '(document:pointerup)': 'drop($event)',
    '(document:pointercancel)': 'cancel()',
    '(document:keydown.escape)': 'cancel()',
  },
})
export class GanttChart {
  readonly store = inject(PlanStore);
  private readonly destroyRef = inject(DestroyRef);
  readonly row = ROW;
  readonly bar = BAR;
  readonly headerHeight = HEADER;
  readonly today = localToday();
  readonly shortDate = shortDate;
  readonly signed = signed;

  private readonly scroller = viewChild.required<ElementRef<HTMLElement>>('scroller');
  private readonly canvas = viewChild<ElementRef<SVGSVGElement>>('canvas');
  private readonly list = viewChild<ElementRef<HTMLElement>>('list');
  private readonly drag = signal<Drag | null>(null);
  /** While a link is drawn: the end of the line and the task under it. */
  readonly wire = signal<{ path: string; target: Task | null; allowed: boolean } | null>(null);
  readonly dragging = computed(() => !!this.drag()?.active);

  /** Visible width of the chart, without the task list. */
  private readonly room = signal(900);

  readonly px = computed(() => {
    const zoom = this.store.zoom();
    if (zoom !== 'fit') return DAY_WIDTH[zoom];
    // Uses the saved plan, so the scale holds still while something is dragged.
    const { from, to } = this.extent();
    const days = to - from + LEAD;
    return Math.min(Math.max(this.room() / (days * 1.12), 2), DAY_WIDTH.days);
  });

  /** From the first to the last date that matters, without what is being tried out. */
  private readonly extent = computed(() => {
    const { baseline, target } = this.store.plan();
    const { startDay, finishDay } = this.store.saved();
    const dates = Object.values(baseline ?? {});
    return {
      from: Math.min(startDay, ...dates.map((d) => toDay(d.start))),
      to: Math.max(finishDay, target ? toDay(target) : 0, ...dates.map((d) => toDay(d.finish))),
    };
  });

  readonly range = computed(() => {
    const { from, to } = this.extent();
    const last = Math.max(to, this.store.shown().finishDay);
    const start = from - LEAD;
    // Room to drag to the right, and enough days to fill the window.
    return { from: start, to: Math.max(last + 30, start + Math.ceil(this.room() / this.px())) };
  });
  readonly width = computed(() => (this.range().to - this.range().from) * this.px());
  readonly height = computed(() => this.store.rows().length * ROW);
  readonly header = computed(() => {
    const { from, to } = this.range();
    return header(from, to, this.px());
  });
  readonly shading = computed(() => {
    const { from, to } = this.range();
    if (unit(this.px()) === 'months') return [];
    return daysOff(from, to, this.store.shown().calendar);
  });

  readonly bars = computed(() => {
    const { calendar, slots, finish } = this.store.shown();
    const saved = this.store.saved();
    const plan = this.store.shownPlan();
    const comparing = this.store.comparing();
    return this.store.rows().flatMap((row, i) => {
      if (row.kind === 'phase') return [];
      const slot = slots.get(row.task.id);
      if (!slot) return [];
      const box = this.box(slot, i);
      const before = saved.slots.get(row.task.id);
      const isMoved =
        comparing && before && (before.start !== slot.start || before.end !== slot.end);
      const baseline = plan.baseline?.[row.task.id];
      const latest = calendar.dayAt(Math.min(slot.end + slot.slack, finish) - 1) + 1;
      return [
        {
          slot,
          box,
          diamond: slot.end === slot.start,
          progress: ((box.right - box.left) * row.task.progress) / 100,
          tail: slot.slack ? Math.max(this.x(latest), box.right) : null,
          ghost: isMoved ? this.box(before, i) : null,
          baseline: baseline && {
            left: this.x(toDay(baseline.start)),
            right: this.x(toDay(baseline.finish) + 1),
          },
          title: this.describe(slot),
        },
      ];
    });
  });

  readonly phaseBars = computed(() => {
    const { slots } = this.store.shown();
    return this.store.rows().flatMap((row, i) => {
      if (row.kind === 'task') return [];
      const list = row.tasks.flatMap((t) => slots.get(t.id) ?? []);
      const left = this.x(Math.min(...list.map((s) => s.startDay)));
      const right = this.x(Math.max(...list.map((s) => s.finishDay)) + 1);
      return [{ name: row.name, left, right, y: i * ROW + ROW / 2 }];
    });
  });

  readonly arrows = computed(() => {
    const shown = this.store.shown();
    const selected = this.store.selectedId();
    const boxes = new Map(this.bars().map((b) => [b.slot.task.id, b]));
    return this.store
      .shownPlan()
      .links.flatMap((link) => {
        const from = boxes.get(link.from);
        const to = boxes.get(link.to);
        if (!from || !to) return [];
        const critical = from.slot.critical && to.slot.critical && isTight(shown, link);
        const near = link.from === selected || link.to === selected;
        const half = to.diamond ? BAR / 2 + 1 : BAR / 2;
        return [
          {
            id: `${link.from}>${link.to}`,
            path: route(link.type, from.box, to.box, half, ROW),
            critical,
            near,
          },
        ];
      })
      .sort((a, b) => Number(a.critical) - Number(b.critical) || Number(a.near) - Number(b.near));
  });

  readonly lines = computed(() => {
    const { from, to } = this.range();
    const { target } = this.store.plan();
    return {
      today: this.today >= from && this.today < to ? this.x(this.today) + this.px() / 2 : null,
      target: target ? this.x(toDay(target) + 1) : null,
      finish: this.x(this.store.shown().finishDay + 1),
    };
  });

  constructor() {
    afterNextRender(() => {
      if (typeof ResizeObserver === 'undefined') return;
      const measure = () => {
        const list = this.list()?.nativeElement.offsetWidth ?? 0;
        this.room.set(this.scroller().nativeElement.clientWidth - list);
      };
      const observer = new ResizeObserver(measure);
      observer.observe(this.scroller().nativeElement);
      this.destroyRef.onDestroy(() => observer.disconnect());
    });
    afterRenderEffect(() => {
      const id = this.store.selectedId();
      if (id) untracked(() => this.reveal(id));
    });
  }

  /** Scrolls a task into view when it was chosen somewhere else. */
  private reveal(id: string) {
    const bar = this.bars().find((b) => b.slot.task.id === id);
    if (!bar || this.drag()) return;
    const el = this.scroller().nativeElement;
    const { left, right, y } = bar.box;
    const seenX = right > el.scrollLeft && left < el.scrollLeft + this.room() - 20;
    const bottom = el.scrollTop + el.clientHeight - HEADER;
    const seenY = y - ROW / 2 >= el.scrollTop && y + ROW / 2 <= bottom;
    if (seenX && seenY) return;
    el.scrollTo?.({
      left: seenX ? el.scrollLeft : left - this.room() / 4,
      top: seenY ? el.scrollTop : y - el.clientHeight / 2,
    });
  }

  x(day: number): number {
    return (day - this.range().from) * this.px();
  }

  private box(slot: Slot, row: number): Box {
    const y = row * ROW + ROW / 2;
    if (slot.end === slot.start) {
      // A milestone sits at the end of its day, or in the morning of the very first one.
      const first = slot.start === this.store.shown().start;
      const x = this.x(slot.startDay + (first ? 0 : 1));
      return { left: x - BAR / 2, right: x + BAR / 2, y };
    }
    return { left: this.x(slot.startDay), right: this.x(slot.finishDay + 1), y };
  }

  /** Width of the resize handle; a short bar keeps room to be grabbed for a move. */
  edge(box: Box): number {
    return Math.min(6, (box.right - box.left) / 3);
  }

  slot(row: Row): Slot | undefined {
    return row.kind === 'task' ? this.store.shown().slots.get(row.task.id) : undefined;
  }

  describe({ task, startDay, finishDay, critical, slack }: Slot): string {
    const when = task.days
      ? `${workingDays(task.days)}, ${shortDate(startDay)} to ${shortDate(finishDay)}`
      : `milestone, ${shortDate(startDay)}`;
    return `${task.name}: ${when}, ${critical ? 'critical' : `${workingDays(slack)} of slack`}`;
  }

  /** Only one task name is in the tab order; the arrow keys go to the others. */
  isTabStop(row: Row): boolean {
    if (row.kind === 'phase') return true;
    const tasks = this.store.rows().filter((r) => r.kind === 'task');
    const current = tasks.find((r) => r.task.id === this.store.selectedId()) ?? tasks[0];
    return row.task.id === current?.task.id;
  }

  onRowKey(e: KeyboardEvent, task: Task) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const right = e.key === 'ArrowRight';
    if (right || e.key === 'ArrowLeft') {
      if (e.shiftKey) this.store.stretch(task.id, right ? 1 : -1);
      else this.store.nudge(task.id, right ? 1 : -1);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      this.goTo(this.neighbour(e, e.key === 'ArrowDown' ? 1 : -1));
    } else if (e.key === 'Delete') {
      const next = this.neighbour(e, 1) ?? this.neighbour(e, -1);
      this.store.remove(task.id);
      this.goTo(next);
    } else return;
    e.preventDefault();
  }

  private neighbour(e: KeyboardEvent, by: 1 | -1): HTMLElement | undefined {
    const list = this.list()?.nativeElement.querySelectorAll<HTMLElement>('[data-row]') ?? [];
    const names = [...list];
    return names[names.indexOf(e.currentTarget as HTMLElement) + by];
  }

  private goTo(name: HTMLElement | undefined) {
    if (!name) return;
    name.focus();
    this.store.select(name.dataset['row']!);
  }

  grab(e: PointerEvent, kind: DragKind, id: string) {
    if (e.button !== 0) return;
    // A finger scrolls the chart, unless the task was selected first.
    if (e.pointerType === 'touch' && this.store.selectedId() !== id) return;
    e.preventDefault();
    this.drag.set({
      kind,
      id,
      pointer: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      scroll: this.scroller().nativeElement.scrollLeft,
      active: false,
    });
  }

  /** Keeps the browser from scrolling with the finger that holds a bar. */
  keepFinger(e: TouchEvent) {
    if (this.drag() && e.cancelable) e.preventDefault();
  }

  dragTo(e: PointerEvent) {
    let d = this.drag();
    if (!d || e.pointerId !== d.pointer) return;
    if (!d.active) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < THRESHOLD) return;
      d = { ...d, active: true };
      this.drag.set(d);
      this.store.select(d.id);
      this.store.trial.set(null);
      this.store.message.set('');
    }
    this.scrollAtEdge(e);
    if (d.kind === 'link') this.drawWire(e, d.id);
    else this.store.preview.set(this.planFor(d, e));
  }

  /** The day at which the dragged edge would land. */
  private dayFor(d: Drag, e: PointerEvent): number {
    const slot = this.store.saved().slots.get(d.id)!;
    const dx = e.clientX - d.x + this.scroller().nativeElement.scrollLeft - d.scroll;
    return (d.kind === 'move' ? slot.startDay : slot.finishDay) + Math.round(dx / this.px());
  }

  private planFor(d: Drag, e: PointerEvent): Plan {
    const day = Math.max(this.dayFor(d, e), 0);
    const plan = this.store.plan();
    return d.kind === 'move'
      ? moveTaskTo(plan, d.id, day)
      : finishTaskOn(plan, d.id, day, MAX_DAYS);
  }

  private scrollAtEdge(e: PointerEvent) {
    const el = this.scroller().nativeElement;
    const r = el.getBoundingClientRect();
    if (e.clientX > r.right - 30) el.scrollLeft += 14;
    else if (e.clientX < r.left + (this.list()?.nativeElement.offsetWidth ?? 0) + 30) {
      el.scrollLeft -= 14;
    }
  }

  private drawWire(e: PointerEvent, id: string) {
    const r = this.canvas()!.nativeElement.getBoundingClientRect();
    const y = e.clientY - r.top;
    const row = this.store.rows()[Math.floor(y / ROW)];
    const target = row?.kind === 'task' && row.task.id !== id ? row.task : null;
    const box = this.bars().find((b) => b.slot.task.id === id)!.box;
    this.wire.set({
      path: `M${box.right} ${box.y}L${e.clientX - r.left} ${y}`,
      target,
      allowed: !!target && !linkProblem(this.store.plan(), id, target.id),
    });
  }

  drop(e: PointerEvent) {
    const d = this.drag();
    if (!d || e.pointerId !== d.pointer) return;
    const target = this.wire()?.target;
    this.stop();
    if (!d.active) {
      this.store.select(d.id);
    } else if (d.kind === 'link') {
      if (target) this.store.addLink(d.id, target.id);
    } else if (d.kind === 'move') {
      const day = Math.max(this.dayFor(d, e), 0);
      if (day !== this.store.saved().slots.get(d.id)!.startDay) this.store.moveTo(d.id, day);
    } else {
      const { days } = this.planFor(d, e).tasks.find((t) => t.id === d.id)!;
      if (days !== this.store.saved().slots.get(d.id)!.task.days) this.store.patch(d.id, { days });
    }
  }

  cancel() {
    if (this.drag()) this.stop();
  }

  private stop() {
    this.drag.set(null);
    this.wire.set(null);
    this.store.preview.set(null);
  }

  scrollToToday() {
    const el = this.scroller().nativeElement;
    const { startDay } = this.store.saved();
    const day = this.lines().today === null ? startDay : this.today;
    el.scrollTo?.({ left: this.x(day) - this.room() / 3, behavior: 'smooth' });
  }
}
