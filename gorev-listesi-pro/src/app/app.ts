import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { TaskEditor, TaskChanges } from './components/task-editor';
import { ShortcutHelp } from './components/shortcut-help';
import { TaskItem } from './components/task-item';
import { formatDue } from './lib/dates';
import { parseQuickAdd } from './lib/quick-add';
import { Keymap, ShortcutAction } from './lib/shortcuts';
import { PRIORITIES, PRIORITY_LABEL, Priority, SORTS, SortKey, Task, VIEWS, View } from './lib/types';
import { parseBackup, toBackup } from './lib/validate';
import { TaskStore } from './task.store';

const THEME_KEY = 'gorev-listesi-pro:theme';

@Component({
  selector: 'app-root',
  imports: [ReactiveFormsModule, TaskItem, TaskEditor, ShortcutHelp],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown)': 'onKey($event)' },
  templateUrl: './app.html',
})
export class App {
  protected readonly store = inject(TaskStore);
  private readonly injector = inject(Injector);
  private readonly keymap = new Keymap();

  protected readonly views = VIEWS;
  protected readonly sorts = SORTS;
  protected readonly priorities = PRIORITIES;
  protected readonly priorityLabel = PRIORITY_LABEL;

  protected readonly addControl = new FormControl('', { nonNullable: true });
  private readonly addText = signal('');
  protected readonly preview = computed(() => {
    const text = this.addText();
    if (!/[!@#]/.test(text)) return null;
    const p = parseQuickAdd(text, this.store.today());
    return {
      ...p,
      dueLabel: p.due ? formatDue(p.due, this.store.today()) : null,
    };
  });

  protected readonly editing = signal<Task | null>(null);
  protected readonly helpOpen = signal(false);
  protected readonly importError = signal<string | null>(null);
  protected readonly dark = signal(
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark'),
  );

  protected readonly viewLabel = computed(
    () => VIEWS.find((v) => v.id === this.store.view())?.label ?? '',
  );
  /** Roving tabindex target: the selected row, or the first one. */
  protected readonly tabStopId = computed(
    () => this.store.selected()?.id ?? this.store.visible()[0]?.id ?? null,
  );
  protected readonly emptyText = computed(() => {
    if (this.store.hasFilters()) return { title: 'No task matches these filters', hint: 'Try another word or clear the filters.' };
    switch (this.store.view()) {
      case 'today': return { title: 'Nothing due today', hint: 'Add one with “@today”, or enjoy the free time.' };
      case 'upcoming': return { title: 'Nothing due in the next 7 days', hint: 'Plan ahead with “@fri” or “@+3”.' };
      case 'overdue': return { title: 'No overdue tasks', hint: 'You are on top of everything.' };
      case 'done': return { title: 'No completed tasks yet', hint: 'Press X on a task to complete it.' };
      default: return { title: 'Your list is empty', hint: 'Type a task above and press Enter.' };
    }
  });

  constructor() {
    this.addControl.valueChanges.subscribe((v) => this.addText.set(v));
    // The toast hides itself after a few seconds; the live region text goes with it.
    effect((onCleanup) => {
      if (!this.store.announcement()) return;
      const id = setTimeout(() => this.store.announce(''), 6000);
      onCleanup(() => clearTimeout(id));
    });
  }

  // ---- actions -------------------------------------------------------------

  protected add() {
    const task = this.store.quickAdd(this.addControl.value);
    if (!task) {
      this.store.announce('Type a title first.');
      return;
    }
    this.addControl.setValue('');
  }

  protected saveEdit(changes: TaskChanges) {
    const t = this.editing();
    if (!t) return;
    this.store.update(t.id, changes);
    this.editing.set(null);
    this.focusSelected();
  }

  protected openEditor(task: Task) {
    this.store.select(task.id);
    this.editing.set(task);
  }

  protected setView(view: View) {
    this.store.setView(view);
  }

  protected onPriorityFilter(value: string) {
    this.store.setPriorityFilter(value as Priority | 'any');
  }
  protected onSort(value: string) {
    this.store.setSort(value as SortKey);
  }

  protected toggleTheme() {
    const dark = !this.dark();
    this.dark.set(dark);
    document.documentElement.classList.toggle('dark', dark);
    try {
      localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light');
    } catch {
      /* ignore */
    }
  }

  protected exportJson() {
    const blob = new Blob([JSON.stringify(toBackup(this.store.entities()), null, 2)], {
      type: 'application/json',
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `tasks-${this.store.today()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    this.store.announce(`Exported ${this.store.entities().length} tasks.`);
  }

  protected async importJson(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      this.importFrom(await file.text());
    } catch {
      this.importError.set('Could not read that file.');
    }
  }

  /** Separate from the file picker so tests can call it directly. */
  importFrom(text: string) {
    try {
      this.store.replaceAll(parseBackup(text));
      this.importError.set(null);
    } catch (e) {
      this.importError.set((e as Error).message);
    }
  }

  // ---- keyboard ------------------------------------------------------------

  protected onKey(e: KeyboardEvent) {
    if (this.editing() || this.helpOpen()) return; // the modal handles its own keys
    const target = e.target as HTMLElement | null;
    const typing =
      !!target &&
      (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
    if (typing && e.key === 'Escape') {
      target.blur();
      if (target.id === 'search' && this.store.query()) this.store.setQuery('');
      this.focusSelected();
      return;
    }
    // Buttons and links keep Enter/Space for themselves.
    if (target && ['BUTTON', 'A'].includes(target.tagName) && (e.key === 'Enter' || e.key === ' ')) return;
    const action = this.keymap.resolve({
      key: e.key,
      ctrlKey: e.ctrlKey,
      metaKey: e.metaKey,
      altKey: e.altKey,
      typing,
    });
    if (!action) return;
    e.preventDefault();
    this.run(action);
  }

  run(action: ShortcutAction) {
    const sel = this.store.selected();
    switch (action.type) {
      case 'focusAdd': return document.getElementById('quick-add')?.focus();
      case 'focusSearch': return document.getElementById('search')?.focus();
      case 'next': this.store.move(1); return this.focusSelected();
      case 'prev': this.store.move(-1); return this.focusSelected();
      case 'first': this.store.move('first'); return this.focusSelected();
      case 'last': this.store.move('last'); return this.focusSelected();
      case 'view': return this.setView(action.view);
      case 'undo': return this.store.undo();
      case 'help': return this.helpOpen.set(true);
    }
    if (!sel) {
      this.store.announce('Select a task first (J / K).');
      return;
    }
    switch (action.type) {
      case 'toggle': this.store.toggle(sel.id); return this.focusSelected();
      case 'edit': return this.openEditor(sel);
      case 'delete': this.store.remove(sel.id); return this.focusSelected();
      case 'priority': return this.store.setPriority(sel.id, action.priority);
      case 'dueToday': return this.store.setDueIn(sel.id, 0);
      case 'dueTomorrow': return this.store.setDueIn(sel.id, 1);
    }
  }

  private focusSelected() {
    afterNextRender(
      () => {
        const id = this.store.selectedId();
        if (id) document.getElementById(`task-${id}`)?.focus({ preventScroll: false });
      },
      { injector: this.injector },
    );
  }
}
