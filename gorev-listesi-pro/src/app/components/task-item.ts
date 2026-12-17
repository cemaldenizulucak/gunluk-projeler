import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { dueState, formatDue } from '../lib/dates';
import { PRIORITY_LABEL, Task } from '../lib/types';

@Component({
  selector: 'app-task-item',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    role: 'listitem',
    class: 'block',
  },
  template: `
    <div
      [id]="'task-' + task().id"
      class="task-row group"
      [class.task-row-on]="selected()"
      [attr.tabindex]="focusable() ? 0 : -1"
      [attr.aria-current]="selected() ? 'true' : null"
      [attr.aria-label]="ariaLabel()"
      (click)="select.emit()"
      (focus)="select.emit()"
    >
      <span class="prio-bar" [attr.data-priority]="task().priority" aria-hidden="true"></span>
      <input
        type="checkbox"
        class="check"
        [checked]="task().done"
        [attr.aria-label]="(task().done ? 'Reopen ' : 'Complete ') + task().title"
        tabindex="-1"
        (click)="$event.stopPropagation()"
        (change)="toggle.emit()"
      />
      <div class="min-w-0 flex-1">
        <p class="font-medium break-words sm:truncate" [class.line-through]="task().done" [class.opacity-60]="task().done">
          {{ task().title }}
        </p>
        @if (task().notes) {
          <p class="truncate text-xs text-slate-500 dark:text-slate-400">{{ task().notes }}</p>
        }
        <div class="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
          @if (task().priority !== 'none') {
            <span class="chip" [attr.data-priority]="task().priority">{{ priorityLabel() }}</span>
          }
          @if (due(); as d) {
            <span class="chip" [attr.data-due]="d.state">
              <span aria-hidden="true">◷</span> {{ d.label }}
            </span>
          }
          @for (tag of task().tags; track tag) {
            <button type="button" tabindex="-1" class="chip chip-tag" (click)="$event.stopPropagation(); tagClick.emit(tag)">
              #{{ tag }}
            </button>
          }
        </div>
      </div>
      <div class="flex shrink-0 gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100" [class.sm:opacity-100]="selected()">
        <button type="button" class="icon-btn" tabindex="-1" [attr.aria-label]="'Edit ' + task().title" (click)="$event.stopPropagation(); edit.emit()">✎</button>
        <button type="button" class="icon-btn icon-btn-danger" tabindex="-1" [attr.aria-label]="'Delete ' + task().title" (click)="$event.stopPropagation(); remove.emit()">🗑</button>
      </div>
    </div>
  `,
})
export class TaskItem {
  readonly task = input.required<Task>();
  readonly today = input.required<string>();
  readonly selected = input(false);
  /** Roving tabindex: exactly one row in the list is reachable with Tab. */
  readonly focusable = input(false);

  readonly select = output<void>();
  readonly toggle = output<void>();
  readonly edit = output<void>();
  readonly remove = output<void>();
  readonly tagClick = output<string>();

  protected readonly priorityLabel = computed(() => PRIORITY_LABEL[this.task().priority]);
  protected readonly due = computed(() => {
    const d = this.task().due;
    if (!d) return null;
    return { label: formatDue(d, this.today()), state: this.task().done ? 'none' : dueState(d, this.today()) };
  });
  protected readonly ariaLabel = computed(() => {
    const t = this.task();
    const parts = [t.title, t.done ? 'completed' : 'open'];
    if (t.priority !== 'none') parts.push(`${t.priority} priority`);
    const d = this.due();
    if (d) parts.push(`due ${d.label}`);
    if (t.tags.length) parts.push(`tags ${t.tags.join(', ')}`);
    return parts.join(', ');
  });
}
