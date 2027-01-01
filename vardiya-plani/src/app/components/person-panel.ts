import { Component, computed, inject, input } from '@angular/core';
import { Wish } from '../engine/model';
import { hours, shortDay, WEEKDAYS } from '../engine/time';
import { RosterStore } from '../roster-store';
import { Icon } from './icon';

/** One person: days of this week, hours and skills. Every change is saved at once. */
@Component({
  selector: 'app-person-panel',
  imports: [Icon],
  template: `
    @if (person(); as p) {
      <header class="flex items-start justify-between gap-2">
        <div>
          <h2 class="text-xl leading-snug">{{ p.name }}</h2>
          <p class="text-muted">{{ worked() }} h planned this week</p>
        </div>
        <button
          type="button"
          class="btn-icon"
          aria-label="Close"
          (click)="store.selection.set(null)"
        >
          <app-icon name="close" />
        </button>
      </header>

      <fieldset class="mt-5">
        <legend class="label">This week</legend>
        <div class="divide-y divide-line">
          @for (d of days(); track d.day) {
            <label class="flex items-center justify-between gap-3 py-1">
              <span>{{ shortDay(d.day) }}</span>
              <select
                class="field w-40"
                [value]="d.wish"
                (change)="store.setDay(p.id, d.day, wish($any($event.target).value))"
              >
                <option value="" [selected]="d.wish === ''">Can work</option>
                <option value="rather" [selected]="d.wish === 'rather'">Rather not</option>
                <option value="off" [selected]="d.wish === 'off'">Away</option>
              </select>
            </label>
          }
        </div>
      </fieldset>
      @if (conflicts()) {
        <div class="mt-3 rounded-lg bg-alarm-soft p-3">
          <p>
            {{ p.name }} has
            {{ conflicts() === 1 ? 'a shift that breaks' : conflicts() + ' shifts that break' }} a
            rule now.
          </p>
          <button type="button" class="btn mt-2" (click)="store.run('repair')">Repair week</button>
        </div>
      }

      <div class="mt-5 grid grid-cols-2 gap-3">
        <label class="col-span-2">
          <span class="label">Name</span>
          <input class="field" maxlength="40" [value]="p.name" (change)="rename($event)" />
        </label>
        <label>
          <span class="label">Hours a week</span>
          <input
            class="field"
            type="number"
            min="0"
            max="168"
            [value]="p.target"
            (change)="setHours($event, 'target')"
          />
        </label>
        <label>
          <span class="label">Never above</span>
          <input
            class="field"
            type="number"
            min="0"
            max="168"
            [value]="p.max"
            (change)="setHours($event, 'max')"
          />
        </label>
      </div>

      <fieldset class="mt-5">
        <legend class="label">Trained for</legend>
        <div class="flex flex-wrap gap-x-5 gap-y-2">
          @for (s of store.roster().skills; track s) {
            <label class="flex items-center gap-2">
              <input
                type="checkbox"
                class="size-4.5 accent-strong"
                [checked]="p.skills.includes(s)"
                (change)="toggleSkill(s)"
              />{{ s }}
            </label>
          }
        </div>
      </fieldset>

      <button type="button" class="btn mt-8 text-alarm" (click)="store.removePerson(p.id)">
        Remove from team
      </button>
    }
  `,
})
export class PersonPanel {
  protected readonly store = inject(RosterStore);
  readonly id = input.required<string>();
  protected readonly shortDay = shortDay;
  protected readonly person = computed(() => this.store.person(this.id()));
  private readonly index = computed(() =>
    this.store.roster().people.findIndex((p) => p.id === this.id()),
  );
  protected readonly worked = computed(() => hours(this.store.board().minutes[this.index()] ?? 0));
  protected readonly days = computed(() =>
    WEEKDAYS.map((_, i) => {
      const day = this.store.week() + i;
      return { day, wish: this.person()?.days[day] ?? '' };
    }),
  );
  protected readonly conflicts = computed(() => {
    const { assign } = this.store.plan();
    return [...this.store.broken().keys()].filter((id) => assign[id] === this.id()).length;
  });

  protected wish(value: string): Wish | null {
    return value === 'off' || value === 'rather' ? value : null;
  }

  protected rename(event: Event) {
    const input = event.target as HTMLInputElement;
    const name = input.value.trim();
    if (name) this.store.editPerson(this.id(), { name });
    else input.value = this.person()?.name ?? '';
  }

  protected setHours(event: Event, key: 'target' | 'max') {
    const input = event.target as HTMLInputElement;
    const p = this.person()!;
    const n = input.valueAsNumber;
    if (!(n >= 0 && n <= 168)) {
      input.value = String(p[key]);
      return;
    }
    // The contract can never ask for more than the limit.
    this.store.editPerson(
      p.id,
      key === 'max'
        ? { max: n, target: Math.min(p.target, n) }
        : { target: n, max: Math.max(p.max, n) },
    );
  }

  protected toggleSkill(skill: string) {
    const { skills } = this.person()!;
    this.store.editPerson(this.id(), {
      skills: skills.includes(skill) ? skills.filter((s) => s !== skill) : [...skills, skill],
    });
  }
}
