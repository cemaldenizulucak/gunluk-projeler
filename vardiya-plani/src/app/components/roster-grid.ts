import { CdkDrag, CdkDragEnd, CdkDragMove } from '@angular/cdk/drag-drop';
import { Component, computed, inject, signal } from '@angular/core';
import { Slot } from '../engine/model';
import { clock, DAY, dayOfMonth, hours, shortDay, today, WEEKDAYS } from '../engine/time';
import { RosterStore } from '../roster-store';
import { Icon } from './icon';

/** The week plus a few hours, so that Sunday's night shift fits. */
const WIDTH = 7 * DAY + 440;
const LANE = 38;

interface Bar {
  slot: Slot;
  left: number;
  width: number;
  top: number;
  light: 'morning' | 'afternoon' | 'night';
  broken: string[];
  locked: boolean;
  label: string;
}

@Component({
  selector: 'app-roster-grid',
  imports: [CdkDrag, Icon],
  templateUrl: './roster-grid.html',
  host: { class: 'block min-w-0' },
})
export class RosterGrid {
  protected readonly store = inject(RosterStore);
  protected readonly hours = hours;
  /** Row under the pointer while dragging. */
  protected readonly over = signal<string | null>(null);
  private dragged = false;

  protected readonly days = computed(() =>
    WEEKDAYS.map((name, i) => {
      const day = this.store.week() + i;
      return { day, name, date: dayOfMonth(day), today: day === today(), left: this.x(day * DAY) };
    }),
  );
  protected readonly dayWidth = (DAY / WIDTH) * 100;
  /** 22:00 to 06:00, a little darker. */
  protected readonly nights = Array.from({ length: 8 }, (_, i) => {
    const from = Math.max(0, i * DAY - 120);
    const to = Math.min(WIDTH, i * DAY + 360);
    return { left: (from / WIDTH) * 100, width: ((to - from) / WIDTH) * 100 };
  });

  protected readonly openRows = computed(() => {
    const ends: number[] = [];
    const bars = this.store.open().map((slot) => {
      let lane = ends.findIndex((end) => end <= slot.start);
      if (lane < 0) lane = ends.length;
      ends[lane] = slot.end;
      return this.bar(slot, 4 + lane * LANE);
    });
    return { bars, height: Math.max(1, ends.length) * LANE + 8 };
  });

  protected readonly rows = computed(() => {
    const board = this.store.board();
    const { outside, start } = this.store.problem();
    const slots = this.store.slots();
    const options = new Map(this.store.options().map((o) => [o.person.id, o]));
    return this.store.roster().people.map((person, p) => ({
      person,
      minutes: board.minutes[p],
      over: board.minutes[p] > person.max * 60,
      option: options.get(person.id),
      bars: slots.flatMap((s, i) => (board.holder[i] === p ? [this.bar(s, 4)] : [])),
      days: this.days().flatMap(({ day, left }) =>
        person.days[day] ? [{ left, wish: person.days[day] }] : [],
      ),
      /** The end of last Sunday's night shift. */
      spill: (outside[person.id] ?? [])
        .filter((o) => o.start < start * DAY && o.end > start * DAY)
        .map((o) => ((o.end - start * DAY) / WIDTH) * 100),
    }));
  });

  private x(minute: number) {
    return ((minute - this.store.week() * DAY) / WIDTH) * 100;
  }

  private bar(slot: Slot, top: number): Bar {
    const at = (((slot.start + slot.end) / 2) % DAY) / 60;
    const broken = this.store.why(this.store.broken().get(slot.id) ?? []);
    const holder = this.store.board().holder[this.store.slots().indexOf(slot)];
    const who = holder < 0 ? 'open' : this.store.board().people[holder].name;
    return {
      slot,
      left: this.x(slot.start),
      width: ((Math.min(slot.end, this.store.week() * DAY + WIDTH) - slot.start) / WIDTH) * 100,
      top,
      light: at >= 5 && at < 13 ? 'morning' : at >= 13 && at < 21 ? 'afternoon' : 'night',
      broken,
      locked: this.store.locked().has(slot.id),
      label: [
        `${shortDay(slot.day)}, ${slot.name} ${clock(slot.start)} to ${clock(slot.end)}, ${slot.skill}, ${who}`,
        ...broken,
      ].join('. '),
    };
  }

  protected isSelected(kind: 'slot' | 'person', id: string) {
    const s = this.store.selection();
    return s?.kind === kind && s.id === id;
  }

  protected select(kind: 'slot' | 'person', id: string) {
    // The browser also sends a click at the end of a drag.
    if (this.dragged) return;
    this.store.selection.set(this.isSelected(kind, id) ? null : { kind, id });
  }

  protected startDrag(id: string) {
    this.dragged = true;
    this.store.dragging.set(id);
  }

  protected moveDrag({ pointerPosition: { x, y } }: CdkDragMove) {
    const row = document
      .elementsFromPoint(x, y)
      // The bar itself is under the pointer too, and still belongs to the row it came from.
      .filter((e) => !e.closest('.cdk-drag-dragging'))
      .map((e) => e.closest<HTMLElement>('[data-row]')?.dataset['row'])
      .find(Boolean);
    this.over.set(row ?? null);
  }

  protected endDrag(event: CdkDragEnd, id: string) {
    const row = this.over();
    event.source.reset();
    this.over.set(null);
    this.store.dragging.set(null);
    setTimeout(() => (this.dragged = false));
    if (row === 'open') this.store.free(id);
    else if (row) this.store.give(id, row);
  }
}
