import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { CalendarStore } from '../calendar-store';
import { Occurrence } from '../engine/events';
import { clock, longDay, shortWeekday, WEEKDAYS, zoneCity } from '../engine/format';
import { layoutDay, layoutLanes } from '../engine/layout';
import { DAY_MIN, toInstant, toWall, weekday, ymd } from '../engine/time';
import { describeOccurrence } from '../describe';
import { canDrag, followPointer } from './drag';
import { Icon } from './icon';

const HOUR = 52;
const SNAP = 15;
/** Shorter events are drawn this long, or their title could not be read. */
const MIN_SHOWN = 26;
const snap = (min: number, step = SNAP) => Math.round(min / step) * step;

@Component({
  selector: 'app-week-view',
  imports: [Icon],
  templateUrl: './week-view.html',
  host: { class: 'block min-h-0' },
})
export class WeekView {
  protected readonly store = inject(CalendarStore);
  private readonly layer = viewChild.required<ElementRef<HTMLElement>>('layer');
  private readonly barRow = viewChild<ElementRef<HTMLElement>>('barRow');
  private readonly scroller = viewChild.required<ElementRef<HTMLElement>>('scroller');

  protected readonly hour = HOUR;
  protected readonly time = clock;
  protected readonly long = longDay;
  protected readonly city = zoneCity;
  protected readonly label = describeOccurrence;
  protected readonly date = (day: number) => ymd(day).d;
  protected readonly isSunday = (day: number) => weekday(day) === 6;
  protected readonly weekdayName = (day: number) =>
    this.days().length === 1 ? WEEKDAYS[weekday(day)] : shortWeekday(day);
  protected readonly zone = this.store.zone;
  protected readonly second = this.store.second;
  protected readonly isOpen = this.store.isOpen;

  protected readonly dragging = signal('');
  protected readonly ghost = signal<{ day: number; from: number; to: number } | null>(null);

  protected readonly days = computed(() => {
    const { from, to } = this.store.range();
    return Array.from({ length: to - from + 1 }, (_, i) => from + i);
  });
  protected readonly columns = computed(
    () => `var(--gutter) repeat(${this.days().length}, minmax(0, 1fr))`,
  );

  protected readonly hours = computed(() => {
    const day = this.days()[0];
    return Array.from({ length: 23 }, (_, i) => {
      const at = i + 1;
      const other = this.second()
        ? toWall(toInstant(day, at * 60, this.zone()), this.second())
        : null;
      return {
        at,
        own: clock(at * 60),
        other: other ? clock(other.min) : '',
        newDay: !!other && other.min < 60,
      };
    });
  });

  private readonly isBar = (o: Occurrence) => o.allDay || o.end - o.start >= DAY_MIN * 60_000;

  protected readonly bars = computed(() => {
    const { from, to } = this.store.range();
    const list = this.store.shown().filter(this.isBar);
    const spans = list.map((o) => ({
      id: o.id,
      from: Math.max(from, o.fromDay),
      to: Math.min(to, o.toDay),
    }));
    const lanes = layoutLanes(spans);
    const part = 100 / (to - from + 1);
    return list.map((o, i) => ({
      o,
      lane: lanes.get(o.id)!,
      left: (spans[i].from - from) * part,
      width: (spans[i].to - spans[i].from + 1) * part,
    }));
  });
  protected readonly barRows = computed(() => Math.max(...this.bars().map((b) => b.lane)) + 1);

  protected readonly segments = computed(() => {
    const days = this.days();
    const part = 100 / days.length;
    const timed = this.store.shown().filter((o) => !this.isBar(o));
    return days.flatMap((day, i) => {
      const here = timed.filter((o) => o.fromDay <= day && o.toDay >= day);
      const spans = here.map((o) => {
        const from = o.fromDay === day ? Math.min(o.startMin, DAY_MIN - MIN_SHOWN) : 0;
        const to = o.toDay === day ? o.endMin : DAY_MIN;
        return { id: o.id, from, to: Math.max(to, from + MIN_SHOWN) };
      });
      const slots = layoutDay(spans);
      return here.map((o, k) => {
        const slot = slots.get(o.id)!;
        return {
          id: `${o.id}/${day - o.fromDay}`,
          o,
          day,
          last: o.toDay === day,
          shared: slot.width < slot.cols,
          top: (spans[k].from / 60) * HOUR,
          height: ((spans[k].to - spans[k].from) / 60) * HOUR,
          left: (i + slot.col / slot.cols) * part,
          width: (slot.width / slot.cols) * part,
        };
      });
    });
  });

  protected readonly nowLine = computed(() => {
    const at = toWall(this.store.now(), this.zone());
    const i = this.days().indexOf(at.day);
    return i < 0
      ? null
      : {
          top: (at.min / 60) * HOUR,
          left: (i * 100) / this.days().length,
          width: 100 / this.days().length,
        };
  });

  constructor() {
    afterNextRender(() => (this.scroller().nativeElement.scrollTop = 8 * HOUR - 12));
  }

  private at(e: { clientX: number; clientY: number }): { day: number; min: number } {
    const box = this.layer().nativeElement.getBoundingClientRect();
    const days = this.days();
    const i = Math.floor(((e.clientX - box.left) / box.width) * days.length);
    return {
      day: days[0] + Math.max(0, Math.min(days.length - 1, i)),
      min: Math.max(0, Math.min(DAY_MIN, ((e.clientY - box.top) / HOUR) * 60)),
    };
  }

  private scrollNearEdge(e: PointerEvent): void {
    const el = this.scroller().nativeElement;
    const box = el.getBoundingClientRect();
    if (e.clientY > box.bottom - 30) el.scrollTop += 12;
    else if (e.clientY < box.top + 90) el.scrollTop -= 12;
  }

  protected startCreate(down: PointerEvent): void {
    if (!canDrag(down) || down.target !== this.layer().nativeElement) return;
    const start = this.at(down);
    const first = Math.min(Math.floor(start.min / 30) * 30, DAY_MIN - 30);
    followPointer(down, {
      move: (e) => {
        this.scrollNearEdge(e);
        const now = snap(this.at(e).min);
        this.ghost.set({
          day: start.day,
          from: Math.min(first, now),
          to: Math.max(first + SNAP, now),
        });
      },
      end: () => {
        const g = this.ghost();
        this.ghost.set(null);
        if (g) this.store.create({ day: g.day, min: g.from, len: g.to - g.from });
        else this.store.create({ day: start.day, min: Math.min(first, DAY_MIN - 60) });
      },
      cancel: () => this.ghost.set(null),
    });
  }

  protected tapCreate(e: MouseEvent): void {
    if ((e as PointerEvent).pointerType !== 'touch' || e.target !== this.layer().nativeElement)
      return;
    const { day, min } = this.at(e);
    this.store.create({ day, min: Math.min(Math.floor(min / 30) * 30, DAY_MIN - 60) });
  }

  protected startMove(down: PointerEvent, o: Occurrence, grabbedDay: number): void {
    if (!canDrag(down)) return;
    const start = this.at(down);
    this.follow(down, o, (e) => {
      const now = this.at(e);
      const total =
        snap(o.startMin + now.min - start.min) + (o.fromDay + now.day - grabbedDay) * DAY_MIN;
      const day = Math.floor(total / DAY_MIN);
      return this.store.movedTo(o, day, total - day * DAY_MIN, o.len);
    });
  }

  protected startResize(down: PointerEvent, o: Occurrence, day: number): void {
    if (!canDrag(down)) return;
    down.stopPropagation();
    this.follow(down, o, (e) => {
      const end = snap(this.at(e).min) + (day - o.fromDay) * DAY_MIN;
      return this.store.movedTo(o, o.fromDay, o.startMin, Math.max(SNAP, end - o.startMin));
    });
  }

  protected dragBar(down: PointerEvent, o: Occurrence): void {
    const row = this.barRow()?.nativeElement;
    if (!canDrag(down) || !row) return;
    const column = row.getBoundingClientRect().width / this.days().length;
    this.follow(down, o, (e) => {
      const by = Math.round((e.clientX - down.clientX) / column);
      return this.store.movedTo(o, o.fromDay + by, o.startMin, o.len);
    });
  }

  private follow(
    down: PointerEvent,
    o: Occurrence,
    edit: (e: PointerEvent) => ReturnType<CalendarStore['movedTo']>,
  ): void {
    followPointer(down, {
      move: (e) => {
        this.scrollNearEdge(e);
        this.dragging.set(o.id);
        this.store.drag.set(edit(e));
      },
      end: () => {
        this.dragging.set('');
        const last = this.store.drag();
        if (last) this.store.drop(last);
      },
      cancel: () => {
        this.dragging.set('');
        this.store.drag.set(null);
      },
    });
  }

  /** Alt + arrows move an event, Alt + Shift + up or down changes its length. */
  protected nudge(e: KeyboardEvent, o: Occurrence): void {
    if (!e.altKey) return;
    const days = { ArrowLeft: -1, ArrowRight: 1 }[e.key] ?? 0;
    const mins = o.allDay ? 0 : ({ ArrowUp: -SNAP, ArrowDown: SNAP }[e.key] ?? 0);
    if (!days && !mins) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.shiftKey && mins) {
      if (o.len + mins >= SNAP)
        this.store.drop(this.store.movedTo(o, o.fromDay, o.startMin, o.len + mins));
      return;
    }
    const total = o.startMin + mins;
    const day = o.fromDay + days + Math.floor(total / DAY_MIN);
    this.store.drop(this.store.movedTo(o, day, (total + DAY_MIN) % DAY_MIN, o.len));
  }
}
