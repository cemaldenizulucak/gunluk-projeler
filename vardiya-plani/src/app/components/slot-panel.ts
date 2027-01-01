import { Component, computed, inject, input } from '@angular/core';
import { clock, shortDay } from '../engine/time';
import { Option, RosterStore } from '../roster-store';
import { Icon } from './icon';

const ORDER: Option['state'][] = ['holds', 'free', 'swap', 'moves', 'blocked'];

/** One shift: who has it, and for everybody else whether they could and why not. */
@Component({
  selector: 'app-slot-panel',
  imports: [Icon],
  template: `
    @if (slot(); as s) {
      <header class="flex items-start justify-between gap-2">
        <div>
          <h2 class="text-xl leading-snug">{{ shortDay(s.day) }}, {{ s.name }}</h2>
          <p class="text-muted">{{ clock(s.start) }} to {{ clock(s.end) }} · {{ s.skill }}</p>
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

      @if (holder(); as h) {
        <div class="mt-4 rounded-lg border border-line p-3">
          <p>
            <span class="font-semibold">{{ h.person.name }}</span> has this shift.
          </p>
          @for (w of store.why(h.blocks); track w) {
            <p class="text-alarm">{{ w }}</p>
          }
          <div class="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              class="btn"
              [attr.aria-pressed]="locked()"
              (click)="store.toggleLock(s.id)"
            >
              <app-icon name="lock" [size]="15" />{{ locked() ? 'Unlock' : 'Lock' }}
            </button>
            <button type="button" class="btn" (click)="store.free(s.id)">Make open</button>
          </div>
          <p class="mt-2 text-sm text-muted">The planner never changes a locked shift.</p>
        </div>
      } @else {
        <p class="mt-4 font-semibold text-alarm">Nobody has this shift.</p>
      }

      <ul class="mt-4 divide-y divide-line">
        @for (o of others(); track o.person.id) {
          <li class="flex items-center justify-between gap-3 py-2">
            <div class="min-w-0">
              <p class="font-semibold">{{ o.person.name }}</p>
              @if (o.state === 'blocked') {
                @for (w of store.why(o.blocks); track w) {
                  <p class="text-sm text-alarm">{{ w }}</p>
                }
              } @else {
                <p class="text-sm" [class]="o.state === 'moves' ? 'text-muted' : 'text-good'">
                  {{ o.text }}
                </p>
              }
            </div>
            <button
              type="button"
              class="btn min-h-8 px-2.5"
              [attr.aria-label]="verb(o) + ': ' + o.person.name"
              (click)="store.give(s.id, o.person.id, true)"
            >
              {{ verb(o) }}
            </button>
          </li>
        }
      </ul>
      @if (untrained()) {
        <p class="border-t border-line pt-3 text-sm text-muted">
          {{ untrained() }} {{ untrained() === 1 ? 'other is' : 'others are' }} not trained for
          {{ s.skill }}.
        </p>
      }
    }
  `,
})
export class SlotPanel {
  protected readonly store = inject(RosterStore);
  readonly id = input.required<string>();
  protected readonly shortDay = shortDay;
  protected readonly clock = clock;
  protected readonly slot = computed(() => this.store.slot(this.id()));
  protected readonly holder = computed(() => this.store.options().find((o) => o.state === 'holds'));
  protected readonly locked = computed(() => this.store.locked().has(this.id()));
  private readonly trained = computed(() =>
    this.store.options().filter((o) => !o.blocks.some((b) => b.kind === 'skill')),
  );
  protected readonly others = computed(() =>
    this.trained()
      .filter((o) => o.state !== 'holds')
      .sort(
        (a, b) =>
          ORDER.indexOf(a.state) - ORDER.indexOf(b.state) || a.blocks.length - b.blocks.length,
      ),
  );
  protected readonly untrained = computed(
    () => this.store.options().filter((o) => o.state !== 'holds').length - this.others().length,
  );

  protected verb(o: Option) {
    return o.state === 'swap' ? 'Swap' : o.state === 'blocked' ? 'Assign anyway' : 'Assign';
  }
}
