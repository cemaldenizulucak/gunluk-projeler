import { Component, computed, inject } from '@angular/core';
import { count, shortDate } from '../format';
import { PlanStore } from '../plan-store';

/** Shown while no task is selected: the tasks that decide the finish, in order. */
@Component({
  selector: 'app-critical-path',
  template: `
    <section class="p-4" aria-labelledby="path-title">
      <h2 id="path-title" class="text-xl font-semibold">What decides the finish</h2>
      <p class="mt-1 mb-4 text-muted">
        These {{ count(path().length, 'task') }} have no slack. The other {{ rest() }} can slip.
      </p>
      <ol class="ml-1.5 border-l-2 border-critical">
        @for (s of path(); track s.task.id) {
          <li>
            <button
              type="button"
              class="-ml-[7px] flex w-full items-baseline gap-2.5 rounded py-1 text-left hover:bg-off"
              (click)="store.select(s.task.id)"
            >
              <span
                class="size-3 shrink-0 bg-critical"
                [class]="s.task.days ? 'rounded-full' : 'rotate-45'"
                aria-hidden="true"
              ></span>
              <span class="min-w-0 flex-1">{{ s.task.name }}</span>
              <span class="text-sm text-muted tabular-nums">{{ shortDate(s.finishDay) }}</span>
            </button>
          </li>
        }
      </ol>
      <h3 class="mt-6 font-semibold">In the chart</h3>
      <ul class="mt-1 grid gap-1 text-muted">
        <li>Drag a bar to move it, or its right end to change its length.</li>
        <li>Drag the small circle onto another row to link two tasks.</li>
        <li>The thin line after a bar is its slack.</li>
        <li>Keys: ← → move the task, Shift + ← → change its length, N adds one.</li>
      </ul>
    </section>
  `,
})
export class CriticalPath {
  readonly store = inject(PlanStore);
  readonly count = count;
  readonly shortDate = shortDate;
  readonly path = computed(() =>
    [...this.store.saved().slots.values()]
      .filter((s) => s.critical)
      .sort((a, b) => a.start - b.start || a.end - b.end),
  );
  readonly rest = computed(() => this.store.plan().tasks.length - this.path().length);
}
