import { Component, computed, inject, output, signal } from '@angular/core';
import { CalendarStore } from '../calendar-store';
import { longDay, MONTHS, WEEKDAYS, zoneCity } from '../engine/format';
import { allZones, firstOfMonth, monthOf, weekday, weekStart, ymd } from '../engine/time';
import { Icon } from './icon';

@Component({
  selector: 'app-side-bar',
  imports: [Icon],
  template: `
    <section class="overflow-hidden rounded-md bg-surface shadow-sm" aria-label="Pick a date">
      <div class="flex items-center justify-between bg-red-fill pr-1 pl-3 text-white">
        <h2 class="font-semibold">{{ monthTitle() }}</h2>
        <span class="flex">
          <button
            type="button"
            class="btn-icon outline-white hover:bg-white/15"
            aria-label="Previous month"
            (click)="turn(-1)"
          >
            <app-icon name="left" />
          </button>
          <button
            type="button"
            class="btn-icon outline-white hover:bg-white/15"
            aria-label="Next month"
            (click)="turn(1)"
          >
            <app-icon name="right" />
          </button>
        </span>
      </div>
      <button
        type="button"
        class="flex w-full items-end gap-3 border-b border-dashed border-line px-3 pt-2 pb-1 text-left hover:bg-quiet"
        (click)="go(store.today())"
        aria-label="Go to today"
      >
        <span class="font-tall text-[92px] leading-[0.8] font-bold tracking-tight tabular-nums">{{
          date(store.today())
        }}</span>
        <span class="pb-1"
          ><b class="block font-semibold">{{ todayName() }}</b
          ><span class="text-sm text-muted">Today, {{ todayMonth() }}</span></span
        >
      </button>
      <div class="grid grid-cols-7 p-2 text-center text-sm tabular-nums">
        @for (n of names; track n; let i = $index) {
          <span class="py-1 text-xs text-muted" [class.text-red]="i === 6" [attr.aria-label]="n">{{
            n[0]
          }}</span>
        }
        @for (day of cells(); track $index) {
          <button
            type="button"
            class="h-7 rounded-sm hover:bg-ink/10"
            [class]="cellClass(day)"
            [attr.aria-label]="long(day)"
            [attr.aria-current]="day === store.today() ? 'date' : null"
            (click)="go(day)"
          >
            {{ date(day) }}
          </button>
        }
      </div>
    </section>

    <fieldset class="mt-5">
      <legend class="label">Calendars</legend>
      @for (c of store.calendars(); track c.id) {
        <div class="flex items-center gap-2.5 py-0.5" [attr.data-cal]="c.id">
          <input
            type="checkbox"
            class="size-4.5 accent-(--full)"
            [checked]="!c.hidden"
            [attr.aria-label]="'Show ' + c.name"
            (change)="store.patchCalendar(c.id, { hidden: !c.hidden })"
          />
          <input
            class="h-7 min-w-0 flex-1 rounded-sm bg-transparent px-1 hover:bg-surface focus:bg-surface"
            maxlength="30"
            [value]="c.name"
            [attr.aria-label]="'Name of ' + c.name"
            (change)="rename(c.id, $event)"
          />
        </div>
      }
    </fieldset>

    <div class="mt-5 grid gap-3">
      <label
        ><span class="label">Show times in</span>
        <select class="field" (change)="store.setZone(value($event))">
          @for (z of zones(); track z) {
            <option [value]="z" [selected]="z === store.zone()">
              {{ z.replaceAll('_', ' ') }}
            </option>
          }
        </select>
      </label>
      <label
        ><span class="label">Second time zone</span>
        <select class="field" (change)="store.setSecond(value($event))">
          <option value="" [selected]="!store.second()">None</option>
          @for (z of zones(); track z) {
            @if (z !== store.zone()) {
              <option [value]="z" [selected]="z === store.second()">
                {{ z.replaceAll('_', ' ') }}
              </option>
            }
          }
        </select>
      </label>
    </div>

    <button type="button" class="btn mt-5 w-full" (click)="files.emit()">Import or export</button>
    <dl class="mt-5 hidden grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm text-muted md:grid">
      <dt class="font-semibold">N</dt>
      <dd>new event</dd>
      <dt class="font-semibold">T</dt>
      <dd>today</dd>
      <dt class="font-semibold">D W M</dt>
      <dd>day, week, month</dd>
      <dt class="font-semibold">← →</dt>
      <dd>earlier, later</dd>
      <dt class="font-semibold">Alt + arrows</dt>
      <dd>move the focused event</dd>
    </dl>
  `,
})
export class SideBar {
  protected readonly store = inject(CalendarStore);
  readonly files = output<void>();
  readonly picked = output<void>();
  protected readonly names = WEEKDAYS;
  protected readonly city = zoneCity;
  protected readonly long = longDay;
  protected readonly date = (day: number) => ymd(day).d;
  protected readonly value = (e: Event) => (e.target as HTMLSelectElement).value;

  /** Months turned away from the one on screen; starts over when the calendar itself moves. */
  private readonly turned = signal({ focus: 0, by: 0 });
  private readonly month = computed(() => {
    const t = this.turned();
    return monthOf(this.store.focus()) + (t.focus === this.store.focus() ? t.by : 0);
  });
  protected readonly monthTitle = computed(
    () => `${MONTHS[this.month() % 12]} ${Math.floor(this.month() / 12)}`,
  );
  protected readonly todayName = computed(() => WEEKDAYS[weekday(this.store.today())]);
  protected readonly todayMonth = computed(() => MONTHS[ymd(this.store.today()).m - 1]);
  protected readonly cells = computed(() =>
    Array.from({ length: 42 }, (_, i) => weekStart(firstOfMonth(this.month())) + i),
  );
  protected readonly zones = computed(() =>
    [...new Set([this.store.zone(), ...allZones()])].sort(),
  );

  protected turn(by: number): void {
    const focus = this.store.focus();
    this.turned.update((t) => ({ focus, by: (t.focus === focus ? t.by : 0) + by }));
  }
  protected go(day: number): void {
    this.store.goTo(day);
    this.turned.set({ focus: day, by: 0 });
    this.picked.emit();
  }
  protected cellClass(day: number): string {
    if (day === this.store.today()) return 'bg-red-fill font-semibold text-white hover:bg-red-fill';
    const { from, to } = this.store.range();
    const shown = this.store.view() !== 'month' && day >= from && day <= to ? 'bg-ink/10 ' : '';
    return (
      shown + (monthOf(day) !== this.month() ? 'text-muted' : weekday(day) === 6 ? 'text-red' : '')
    );
  }
  protected rename(id: string, e: Event): void {
    const input = e.target as HTMLInputElement;
    const name = input.value.trim();
    if (name) this.store.patchCalendar(id, { name });
    else input.value = this.store.calendarName(id);
  }
}
