import { ChangeDetectionStrategy, Component, OnInit, input, output } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { PRIORITIES, PRIORITY_LABEL, Priority, Task } from '../lib/types';
import { Modal } from './modal';

export type TaskChanges = Pick<Task, 'title' | 'notes' | 'priority' | 'due' | 'tags'>;

/** "work, Home  #urgent" → ["work", "home", "urgent"] */
export function parseTags(text: string): string[] {
  return [
    ...new Set(
      text
        .split(/[\s,]+/)
        .map((t) => t.replace(/^#/, '').toLowerCase())
        .filter((t) => /^[\p{L}\p{N}_-]+$/u.test(t)),
    ),
  ];
}

@Component({
  selector: 'app-task-editor',
  imports: [ReactiveFormsModule, Modal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-modal heading="Edit task" (closed)="cancel.emit()">
      <form [formGroup]="form" (ngSubmit)="submit()" class="grid gap-4" novalidate>
        <div class="grid gap-1">
          <label for="ed-title" class="label">Title</label>
          <input
            id="ed-title"
            class="field"
            formControlName="title"
            autocomplete="off"
            [attr.aria-invalid]="showError('title')"
            aria-describedby="ed-title-err"
          />
          <p id="ed-title-err" class="text-xs text-rose-600 dark:text-rose-400" aria-live="polite">
            @if (showError('title')) {
              @if (form.controls.title.hasError('maxlength')) { Keep it under 200 characters. }
              @else { A task needs a title. }
            }
          </p>
        </div>
        <div class="grid gap-1">
          <label for="ed-notes" class="label">Notes</label>
          <textarea id="ed-notes" class="field min-h-20" formControlName="notes" rows="3"></textarea>
        </div>
        <div class="grid gap-4 sm:grid-cols-2">
          <div class="grid gap-1">
            <label for="ed-priority" class="label">Priority</label>
            <select id="ed-priority" class="field" formControlName="priority">
              @for (p of priorities; track p) {
                <option [value]="p">{{ labels[p] }}</option>
              }
            </select>
          </div>
          <div class="grid gap-1">
            <label for="ed-due" class="label">Due date</label>
            <input id="ed-due" type="date" class="field" formControlName="due" />
          </div>
        </div>
        <div class="grid gap-1">
          <label for="ed-tags" class="label">Tags</label>
          <input id="ed-tags" class="field" formControlName="tags" placeholder="work, home" aria-describedby="ed-tags-hint" />
          <p id="ed-tags-hint" class="text-xs text-slate-500 dark:text-slate-400">Separate with commas or spaces.</p>
        </div>
        <div class="flex justify-end gap-2">
          <button type="button" class="btn" (click)="cancel.emit()">Cancel</button>
          <button type="submit" class="btn btn-primary">Save</button>
        </div>
      </form>
    </app-modal>
  `,
})
export class TaskEditor implements OnInit {
  readonly task = input.required<Task>();
  readonly save = output<TaskChanges>();
  readonly cancel = output<void>();

  protected readonly priorities = PRIORITIES;
  protected readonly labels = PRIORITY_LABEL;

  protected readonly form = new FormGroup({
    title: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(200), Validators.pattern(/\S/)],
    }),
    notes: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(2000)] }),
    priority: new FormControl<Priority>('none', { nonNullable: true }),
    due: new FormControl('', { nonNullable: true }),
    tags: new FormControl('', { nonNullable: true }),
  });
  private submitted = false;

  ngOnInit() {
    const t = this.task();
    this.form.setValue({
      title: t.title,
      notes: t.notes,
      priority: t.priority,
      due: t.due ?? '',
      tags: t.tags.join(', '),
    });
  }

  protected showError(name: 'title') {
    const c = this.form.controls[name];
    return c.invalid && (c.touched || this.submitted);
  }

  protected submit() {
    this.submitted = true;
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      document.getElementById('ed-title')?.focus();
      return;
    }
    const v = this.form.getRawValue();
    this.save.emit({
      title: v.title.trim(),
      notes: v.notes.trim(),
      priority: v.priority,
      due: v.due || null,
      tags: parseTags(v.tags),
    });
  }
}
