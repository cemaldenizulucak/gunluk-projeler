import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Resume, strength } from '../lib/resume';

@Component({
  selector: 'app-strength-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card" aria-labelledby="strength-title">
      <div class="flex items-center justify-between gap-3">
        <h2 id="strength-title" class="card-title !mb-0">Resume strength</h2>
        <span class="text-sm font-bold tabular-nums" [class]="tone()" data-testid="score">{{ result().score }}%</span>
      </div>
      <div
        class="mt-2 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
        role="progressbar"
        aria-label="Resume strength"
        [attr.aria-valuenow]="result().score"
        aria-valuemin="0"
        aria-valuemax="100"
      >
        <div class="h-full rounded-full transition-[width] duration-300" [class]="bar()" [style.width.%]="result().score"></div>
      </div>
      <ul class="mt-3 grid gap-1 text-xs sm:grid-cols-2">
        @for (c of result().checks; track c.id) {
          <li class="flex items-start gap-1.5" [class]="c.done ? 'text-slate-500 dark:text-slate-400' : 'text-slate-800 dark:text-slate-200'">
            <span aria-hidden="true" [class]="c.done ? 'text-emerald-600' : 'text-slate-400'">{{ c.done ? '✓' : '○' }}</span>
            <span>{{ c.label }}<span class="sr-only">{{ c.done ? ' (done)' : ' (to do)' }}</span></span>
          </li>
        }
      </ul>
    </section>
  `,
})
export class StrengthCard {
  readonly resume = input.required<Resume>();
  readonly result = computed(() => strength(this.resume()));
  readonly tone = computed(() => {
    const s = this.result().score;
    return s >= 80 ? 'text-emerald-600' : s >= 50 ? 'text-amber-600' : 'text-rose-600';
  });
  readonly bar = computed(() => {
    const s = this.result().score;
    return s >= 80 ? 'bg-emerald-500' : s >= 50 ? 'bg-amber-500' : 'bg-rose-500';
  });
}
