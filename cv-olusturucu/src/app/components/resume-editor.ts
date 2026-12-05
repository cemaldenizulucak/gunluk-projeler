import { ChangeDetectionStrategy, Component, Injector, afterNextRender, inject, input } from '@angular/core';
import { AbstractControl, FormArray, NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { LIMITS, emptyEducation, emptyExperience } from '../lib/resume';
import { ResumeForm, educationGroup, experienceGroup } from '../resume-form';

@Component({
  selector: 'app-resume-editor',
  imports: [ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form [formGroup]="form()" novalidate class="space-y-4" (submit)="$event.preventDefault()">
      <details class="card group" open>
        <summary class="section-summary">Personal details</summary>
        <div class="mt-3 grid gap-3 sm:grid-cols-2">
          <div>
            <label class="label" for="name">Full name *</label>
            <input id="name" class="field" formControlName="name" autocomplete="name" [attr.aria-invalid]="bad(c().name)" aria-describedby="name-err" />
            @if (bad(c().name)) {
              <p id="name-err" class="err">Your name is required.</p>
            }
          </div>
          <div>
            <label class="label" for="title">Job title</label>
            <input id="title" class="field" formControlName="title" placeholder="Frontend Developer" autocomplete="organization-title" />
          </div>
          <div>
            <label class="label" for="email">Email</label>
            <input id="email" type="email" class="field" formControlName="email" autocomplete="email" [attr.aria-invalid]="bad(c().email)" aria-describedby="email-err" />
            @if (bad(c().email)) {
              <p id="email-err" class="err">That doesn't look like an email address.</p>
            }
          </div>
          <div>
            <label class="label" for="phone">Phone</label>
            <input id="phone" type="tel" class="field" formControlName="phone" autocomplete="tel" />
          </div>
          <div>
            <label class="label" for="location">Location</label>
            <input id="location" class="field" formControlName="location" placeholder="City or Remote" />
          </div>
          <div>
            <label class="label" for="website">Website / GitHub</label>
            <input id="website" class="field" formControlName="website" placeholder="github.com/you" autocomplete="url" />
          </div>
        </div>
        <div class="mt-3">
          <div class="flex items-baseline justify-between">
            <label class="label" for="summary">Summary</label>
            <span class="text-[11px] tabular-nums" [class]="summaryLen() > 600 ? 'text-amber-600' : 'text-slate-500'">{{ summaryLen() }} chars · aim for 150–600</span>
          </div>
          <textarea id="summary" rows="4" class="field resize-y" formControlName="summary" placeholder="Two or three sentences about what you do best."></textarea>
        </div>
      </details>

      <details class="card group" open>
        <summary class="section-summary">Experience <span class="count">{{ c().experience.length }}</span></summary>
        <div formArrayName="experience" class="mt-3 space-y-3">
          @for (g of c().experience.controls; track g; let i = $index, first = $first, last = $last) {
            <fieldset [formGroupName]="i" class="item" data-testid="exp-item">
              <legend class="sr-only">Role {{ i + 1 }}</legend>
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-semibold text-slate-500 dark:text-slate-400">#{{ i + 1 }} {{ g.controls.role.value || 'New role' }}</span>
                <div class="flex gap-1">
                  <button type="button" class="icon-btn" (click)="move('experience', i, -1)" [disabled]="first" [attr.aria-label]="'Move role ' + (i + 1) + ' up'">↑</button>
                  <button type="button" class="icon-btn" (click)="move('experience', i, 1)" [disabled]="last" [attr.aria-label]="'Move role ' + (i + 1) + ' down'">↓</button>
                  <button type="button" class="icon-btn hover:!text-rose-600" (click)="remove('experience', i)" [attr.aria-label]="'Remove role ' + (i + 1)">✕</button>
                </div>
              </div>
              <div class="grid gap-3 sm:grid-cols-2">
                <div>
                  <label class="label" [for]="'exp-role-' + i">Role *</label>
                  <input class="field" [id]="'exp-role-' + i" formControlName="role" [attr.aria-invalid]="bad(g.controls.role)" />
                  @if (bad(g.controls.role)) {
                    <p class="err">Add a role title or remove this entry.</p>
                  }
                </div>
                <div>
                  <label class="label" [for]="'exp-company-' + i">Company</label>
                  <input class="field" [id]="'exp-company-' + i" formControlName="company" />
                </div>
                <div>
                  <label class="label" [for]="'exp-start-' + i">Start</label>
                  <input class="field" type="month" [id]="'exp-start-' + i" formControlName="start" placeholder="YYYY-MM" />
                </div>
                <div>
                  <label class="label" [for]="'exp-end-' + i">End</label>
                  <input class="field disabled:opacity-50" type="month" [id]="'exp-end-' + i" formControlName="end" placeholder="YYYY-MM" [attr.aria-invalid]="g.hasError('range')" [readonly]="g.controls.current.value" />
                  <label class="mt-1.5 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                    <input type="checkbox" formControlName="current" class="size-4 accent-indigo-600" /> I work here now
                  </label>
                </div>
              </div>
              @if (g.hasError('range')) {
                <p class="err" role="alert">End date is before the start date.</p>
              }
              <div>
                <label class="label" [for]="'exp-loc-' + i">Location</label>
                <input class="field" [id]="'exp-loc-' + i" formControlName="location" />
              </div>
              <div>
                <label class="label" [for]="'exp-bullets-' + i">Achievements <span class="font-normal text-slate-400">(one per line, numbers help)</span></label>
                <textarea class="field resize-y" rows="4" [id]="'exp-bullets-' + i" formControlName="bullets" placeholder="Cut page load time by 30% by…"></textarea>
              </div>
            </fieldset>
          } @empty {
            <p class="empty">No roles yet. Add your most recent job first.</p>
          }
          <button type="button" class="btn-ghost w-full border border-dashed border-slate-300 dark:border-slate-700" (click)="addExperience()" [disabled]="c().experience.length >= limits.experience">
            + Add role
          </button>
        </div>
      </details>

      <details class="card group" open>
        <summary class="section-summary">Education <span class="count">{{ c().education.length }}</span></summary>
        <div formArrayName="education" class="mt-3 space-y-3">
          @for (g of c().education.controls; track g; let i = $index, first = $first, last = $last) {
            <fieldset [formGroupName]="i" class="item" data-testid="edu-item">
              <legend class="sr-only">Education {{ i + 1 }}</legend>
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-semibold text-slate-500 dark:text-slate-400">#{{ i + 1 }} {{ g.controls.degree.value || 'New entry' }}</span>
                <div class="flex gap-1">
                  <button type="button" class="icon-btn" (click)="move('education', i, -1)" [disabled]="first" [attr.aria-label]="'Move education ' + (i + 1) + ' up'">↑</button>
                  <button type="button" class="icon-btn" (click)="move('education', i, 1)" [disabled]="last" [attr.aria-label]="'Move education ' + (i + 1) + ' down'">↓</button>
                  <button type="button" class="icon-btn hover:!text-rose-600" (click)="remove('education', i)" [attr.aria-label]="'Remove education ' + (i + 1)">✕</button>
                </div>
              </div>
              <div class="grid gap-3 sm:grid-cols-2">
                <div>
                  <label class="label" [for]="'edu-degree-' + i">Degree</label>
                  <input class="field" [id]="'edu-degree-' + i" formControlName="degree" />
                </div>
                <div>
                  <label class="label" [for]="'edu-school-' + i">School</label>
                  <input class="field" [id]="'edu-school-' + i" formControlName="school" />
                </div>
                <div>
                  <label class="label" [for]="'edu-start-' + i">Start</label>
                  <input class="field" type="month" [id]="'edu-start-' + i" formControlName="start" />
                </div>
                <div>
                  <label class="label" [for]="'edu-end-' + i">End</label>
                  <input class="field" type="month" [id]="'edu-end-' + i" formControlName="end" [attr.aria-invalid]="g.hasError('range')" />
                </div>
              </div>
              @if (g.hasError('range')) {
                <p class="err" role="alert">End date is before the start date.</p>
              }
              <div>
                <label class="label" [for]="'edu-note-' + i">Note</label>
                <input class="field" [id]="'edu-note-' + i" formControlName="note" placeholder="Honours, thesis, GPA…" />
              </div>
            </fieldset>
          } @empty {
            <p class="empty">No education yet.</p>
          }
          <button type="button" class="btn-ghost w-full border border-dashed border-slate-300 dark:border-slate-700" (click)="addEducation()" [disabled]="c().education.length >= limits.education">
            + Add education
          </button>
        </div>
      </details>

      <details class="card group" open>
        <summary class="section-summary">Skills & languages</summary>
        <div class="mt-3 space-y-3">
          <div>
            <label class="label" for="skills">Skills <span class="font-normal text-slate-400">(comma separated)</span></label>
            <textarea id="skills" rows="2" class="field resize-y" formControlName="skills" placeholder="TypeScript, Angular, RxJS"></textarea>
          </div>
          <div>
            <label class="label" for="languages">Languages</label>
            <input id="languages" class="field" formControlName="languages" placeholder="English (native), Turkish (C1)" />
          </div>
        </div>
      </details>
    </form>
  `,
})
export class ResumeEditor {
  readonly form = input.required<ResumeForm>();
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly injector = inject(Injector);
  readonly limits = LIMITS;

  c() {
    return this.form().controls;
  }

  summaryLen() {
    return this.c().summary.value.trim().length;
  }

  bad(ctrl: AbstractControl): boolean {
    return ctrl.invalid && (ctrl.touched || ctrl.dirty);
  }

  addExperience() {
    const arr = this.c().experience;
    arr.push(experienceGroup(this.fb, emptyExperience()));
    this.focus(`exp-role-${arr.length - 1}`);
  }

  addEducation() {
    const arr = this.c().education;
    arr.push(educationGroup(this.fb, emptyEducation()));
    this.focus(`edu-degree-${arr.length - 1}`);
  }

  remove(kind: 'experience' | 'education', i: number) {
    this.c()[kind].removeAt(i);
  }

  /** Reorders without rebuilding the groups, so their state is kept; focus follows the moved item. */
  move(kind: 'experience' | 'education', i: number, dir: -1 | 1) {
    const j = i + dir;
    const ok = kind === 'experience' ? moveIn(this.c().experience, i, j) : moveIn(this.c().education, i, j);
    if (!ok) return;
    const prefix = kind === 'experience' ? 'exp' : 'edu';
    afterNextRender(
      () => {
        const item = document.querySelectorAll<HTMLElement>(`[data-testid="${prefix}-item"]`)[j];
        const btn = item?.querySelector<HTMLButtonElement>(`button[aria-label$="${dir < 0 ? 'up' : 'down'}"]`);
        (btn && !btn.disabled ? btn : item?.querySelector<HTMLElement>('input'))?.focus();
      },
      { injector: this.injector },
    );
  }

  private focus(id: string) {
    afterNextRender(() => document.getElementById(id)?.focus(), { injector: this.injector });
  }
}

function moveIn<T extends AbstractControl>(arr: FormArray<T>, i: number, j: number): boolean {
  if (j < 0 || j >= arr.length) return false;
  const g = arr.at(i) as T;
  arr.removeAt(i, { emitEvent: false });
  arr.insert(j, g);
  return true;
}
