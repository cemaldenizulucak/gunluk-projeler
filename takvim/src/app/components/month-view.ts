import {
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  viewChild,
  afterNextRender,
} from '@angular/core';
import { CalendarStore } from '../calendar-store';
import { describeOccurrence } from '../describe';
import { Occurrence } from '../engine/events';
import { clock, longDay, WEEKDAYS } from '../engine/format';
import { layoutLanes } from '../engine/layout';
import { monthOf, ymd } from '../engine/time';
import { canDrag, followPointer } from './drag';

const LANE = 23;
const HEAD = 34;

@Component({
  selector: 'app-month-view',
  templateUrl: './month-view.html',
  host: { class: 'flex min-h-0 flex-col' },
})
export class MonthView {
  protected readonly store = inject(CalendarStore);
  private readonly grid = viewChild.required<ElementRef<HTMLElement>>('grid');
  protected readonly names = WEEKDAYS;
  protected readonly lane = LANE;
  protected readonly head = HEAD;
  protected readonly time = clock;
  protected readonly long = longDay;
  protected readonly label = describeOccurrence;
  protected readonly date = (day: number) => ymd(day).d;
  protected readonly outside = (day: number) => monthOf(day) !== monthOf(this.store.focus());
  private readonly height = signal(0);

  protected readonly weeks = computed(() => {
    const { from, to } = this.store.range();
    const count = (to - from + 1) / 7;
    const fit = this.height() ? Math.max(2, Math.floor((this.height() / count - HEAD) / LANE)) : 5;
    return Array.from({ length: count }, (_, w) => {
      const start = from + w * 7;
      const list = this.store.shown().filter((o) => o.fromDay <= start + 6 && o.toDay >= start);
      const spans = list.map((o) => ({
        id: o.id,
        from: Math.max(start, o.fromDay),
        to: Math.min(start + 6, o.toDay),
      }));
      const lanes = layoutLanes(spans);
      const cap = Math.max(-1, ...lanes.values()) < fit ? fit : fit - 1;
      const items = list.map((o, i) => ({ o, ...spans[i], lane: lanes.get(o.id)! }));
      return {
        start,
        cap,
        items: items
          .filter((x) => x.lane < cap)
          .map((x) => ({
            ...x,
            id: `${x.o.id}/${w}`,
            col: x.from - start,
            size: x.to - x.from + 1,
          })),
        days: Array.from({ length: 7 }, (_, i) => {
          const day = start + i;
          const here = items.filter((x) => x.from <= day && x.to >= day);
          return { day, all: here.map((x) => x.o), more: here.filter((x) => x.lane >= cap).length };
        }),
      };
    });
  });

  /** Phones list the chosen day below the month. */
  protected readonly agenda = computed(() =>
    this.store
      .shown()
      .filter((o) => o.fromDay <= this.store.focus() && o.toDay >= this.store.focus()),
  );

  constructor() {
    const destroy = inject(DestroyRef);
    afterNextRender(() => {
      const el = this.grid().nativeElement;
      this.height.set(el.clientHeight);
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(() => this.height.set(el.clientHeight));
      observer.observe(el);
      destroy.onDestroy(() => observer.disconnect());
    });
  }

  protected isBar = (o: Occurrence) => o.allDay || o.toDay > o.fromDay;

  private dayAt(e: PointerEvent): number {
    const box = this.grid().nativeElement.getBoundingClientRect();
    const weeks = this.weeks();
    const col = Math.max(0, Math.min(6, Math.floor(((e.clientX - box.left) / box.width) * 7)));
    const row = Math.max(
      0,
      Math.min(weeks.length - 1, Math.floor(((e.clientY - box.top) / box.height) * weeks.length)),
    );
    return weeks[row].start + col;
  }

  protected startMove(down: PointerEvent, o: Occurrence): void {
    if (!canDrag(down)) return;
    const grabbed = this.dayAt(down);
    followPointer(down, {
      move: (e) =>
        this.store.drag.set(
          this.store.movedTo(o, o.fromDay + this.dayAt(e) - grabbed, o.startMin, o.len),
        ),
      end: () => {
        const last = this.store.drag();
        if (last) this.store.drop(last);
      },
      cancel: () => this.store.drag.set(null),
    });
  }

  protected pick(day: number): void {
    if (this.store.narrow()) this.store.goTo(day);
    else this.store.create({ day });
  }

  protected nudge(e: KeyboardEvent, o: Occurrence): void {
    const by = e.altKey
      ? ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key] ?? 0)
      : 0;
    if (!by) return;
    e.preventDefault();
    e.stopPropagation();
    this.store.drop(this.store.movedTo(o, o.fromDay + by, o.startMin, o.len));
  }
}
