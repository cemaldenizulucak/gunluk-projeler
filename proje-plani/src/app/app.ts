import { Component, inject, signal, viewChild } from '@angular/core';
import { CriticalPath } from './components/critical-path';
import { FileDialog } from './components/file-dialog';
import { GanttChart } from './components/gantt-chart';
import { PlanDialog } from './components/plan-dialog';
import { TaskPanel } from './components/task-panel';
import { takeBaseline } from './engine/schedule';
import type { Zoom } from './engine/timeline';
import { count, longDate, signed, workingDays } from './format';
import { KEYS, PlanStore } from './plan-store';

@Component({
  selector: 'app-root',
  imports: [CriticalPath, FileDialog, GanttChart, PlanDialog, TaskPanel],
  templateUrl: './app.html',
  host: { '(document:keydown)': 'onKey($event)' },
})
export class App {
  readonly store = inject(PlanStore);
  readonly dialog = signal<'plan' | 'file' | null>(null);
  readonly dark = signal(document.documentElement.classList.contains('dark'));
  readonly chart = viewChild(GanttChart);
  readonly zooms: { id: Zoom; label: string }[] = [
    { id: 'fit', label: 'Fit' },
    { id: 'days', label: 'Days' },
    { id: 'weeks', label: 'Weeks' },
    { id: 'months', label: 'Months' },
  ];
  readonly count = count;
  readonly longDate = longDate;
  readonly signed = signed;
  readonly workingDays = workingDays;
  readonly abs = Math.abs;

  addTask() {
    this.store.addTask();
    // The panel for the new task has to be on screen first.
    setTimeout(() => {
      const name = document.querySelector<HTMLInputElement>('#task-name');
      name?.focus();
      name?.select();
    });
  }

  setBaseline() {
    this.store.commit(takeBaseline(this.store.plan()));
    this.store.message.set('Baseline set. Later changes are measured against these dates.');
  }

  toggleTheme() {
    const dark = !this.dark();
    this.dark.set(dark);
    document.documentElement.classList.toggle('dark', dark);
    try {
      localStorage.setItem(KEYS.theme, dark ? 'dark' : 'light');
    } catch {
      // The theme still changes, it is just not remembered.
    }
  }

  onKey(e: KeyboardEvent) {
    const typing = (e.target as HTMLElement).closest?.(
      'input:not([type=checkbox], [type=range]), textarea, select',
    );
    if (this.dialog() || typing) return;
    const key = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && !e.altKey && (key === 'z' || key === 'y')) {
      e.preventDefault();
      if (key === 'y' || e.shiftKey) this.store.redo();
      else this.store.undo();
    } else if (key === 'n' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      this.addTask();
    }
  }
}
