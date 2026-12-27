import { Component, computed, inject, output, signal } from '@angular/core';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { isIso, toDay, type Holiday } from '../engine/calendar';
import { holidayProblem } from '../engine/plan';
import { schedule } from '../engine/schedule';
import { longDate, shortDate } from '../format';
import { PlanStore } from '../plan-store';
import { Modal } from './modal';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** Project dates and the working calendar, with the resulting finish before you save. */
@Component({
  selector: 'app-plan-dialog',
  imports: [Modal, ReactiveFormsModule],
  template: `
    <app-modal heading="Plan and calendar" (closed)="closed.emit()" #modal>
      <form class="grid gap-5" [formGroup]="form" (ngSubmit)="save(); valid() && modal.close()">
        <div>
          <label class="label" for="plan-name">Name</label>
          <input id="plan-name" class="field" maxlength="80" formControlName="name" />
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="label" for="plan-start">Project start</label>
            <input id="plan-start" type="date" class="field" formControlName="start" />
          </div>
          <div>
            <label class="label" for="plan-target">Target finish (optional)</label>
            <input id="plan-target" type="date" class="field" formControlName="target" />
          </div>
        </div>
        <fieldset>
          <legend class="label">Working days</legend>
          <div class="flex flex-wrap gap-x-4 gap-y-2" formArrayName="workdays">
            @for (day of days; track day; let i = $index) {
              <label class="flex items-center gap-1.5">
                <input type="checkbox" class="size-4 accent-bar" [formControlName]="i" />
                {{ day }}
              </label>
            }
          </div>
        </fieldset>
        <fieldset>
          <legend class="label">Days off</legend>
          <ul class="mb-3 grid gap-1">
            @for (h of holidays(); track $index) {
              <li class="flex items-center gap-3">
                <span class="tabular-nums">{{ range(h) }}</span>
                <span class="min-w-0 flex-1 truncate text-muted">{{ h.name }}</span>
                <button
                  type="button"
                  class="size-7 rounded hover:bg-off"
                  [attr.aria-label]="'Remove ' + (h.name || range(h))"
                  (click)="removeHoliday($index)"
                >
                  ✕
                </button>
              </li>
            } @empty {
              <li class="hint">None yet.</li>
            }
          </ul>
          <div class="flex flex-wrap items-end gap-2">
            <div class="flex-1">
              <label class="label" for="off-from">First day</label>
              <input #from id="off-from" type="date" class="field" />
            </div>
            <div class="flex-1">
              <label class="label" for="off-to">Last day</label>
              <input #to id="off-to" type="date" class="field" />
            </div>
            <div class="flex-1">
              <label class="label" for="off-name">Name</label>
              <input #name id="off-name" class="field min-w-28" maxlength="60" />
            </div>
            <button
              type="button"
              class="btn"
              (click)="
                addHoliday(from.value, to.value, name.value) &&
                  (from.value = to.value = name.value = '')
              "
            >
              Add
            </button>
          </div>
          @if (holidayError(); as e) {
            <p class="mt-2 font-medium text-alert" role="alert">{{ e }}</p>
          }
        </fieldset>
        <div class="flex flex-wrap items-center gap-3 border-t border-line pt-4">
          <p class="flex-1" aria-live="polite" data-testid="plan-result">{{ result() }}</p>
          <button type="button" class="btn" (click)="modal.close()">Cancel</button>
          <button type="submit" class="btn btn-main" [disabled]="!valid()">Save</button>
        </div>
      </form>
    </app-modal>
  `,
})
export class PlanDialog {
  readonly closed = output<void>();
  private readonly store = inject(PlanStore);
  private readonly plan = this.store.plan();
  readonly days = DAYS;
  readonly holidays = signal<Holiday[]>(this.plan.holidays);
  readonly holidayError = signal<string | null>(null);

  readonly form = new FormGroup({
    name: new FormControl(this.plan.name, { nonNullable: true, validators: Validators.required }),
    start: new FormControl(this.plan.start, { nonNullable: true }),
    target: new FormControl(this.plan.target ?? '', { nonNullable: true }),
    workdays: new FormArray(
      this.plan.workdays.map((on) => new FormControl(on, { nonNullable: true })),
    ),
  });
  private readonly value = toSignal(this.form.valueChanges, { initialValue: this.form.value });

  private readonly problem = computed(() => {
    const { name, start, target, workdays } = this.value();
    if (!name?.trim()) return 'The plan needs a name.';
    if (!isIso(start)) return 'Choose a project start.';
    if (target && !isIso(target)) return 'The target date cannot be used.';
    if (!workdays?.some(Boolean)) return 'Choose at least one working day.';
    return null;
  });
  readonly valid = computed(() => this.problem() === null);

  private readonly draft = computed(() => {
    if (!this.valid()) return null;
    const { name, start, target, workdays } = this.form.getRawValue();
    this.value();
    return {
      ...this.plan,
      name: name.trim(),
      start,
      target: target || null,
      workdays,
      holidays: this.holidays(),
    };
  });
  readonly result = computed(() => {
    const draft = this.draft();
    if (!draft) return this.problem();
    return draft.tasks.length ? `Finishes ${longDate(schedule(draft).finishDay)}` : '';
  });

  range(h: Holiday) {
    const from = shortDate(toDay(h.from));
    return h.from === h.to ? from : `${from} to ${shortDate(toDay(h.to))}`;
  }

  addHoliday(from: string, to: string, name: string): boolean {
    const holiday = { from, to: to || from, name: name.trim() };
    const problem = holidayProblem(holiday);
    this.holidayError.set(problem);
    if (problem) return false;
    this.holidays.update((list) => [...list, holiday].sort((a, b) => a.from.localeCompare(b.from)));
    return true;
  }

  removeHoliday(index: number) {
    this.holidays.update((list) => list.toSpliced(index, 1));
  }

  save() {
    const draft = this.draft();
    if (draft) this.store.commit(draft);
  }
}
