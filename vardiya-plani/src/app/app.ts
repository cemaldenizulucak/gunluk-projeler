import { Component, computed, effect, inject, signal } from '@angular/core';
import { Icon } from './components/icon';
import { PersonPanel } from './components/person-panel';
import { ResultPanel } from './components/result-panel';
import { RosterGrid } from './components/roster-grid';
import { SetupDialog } from './components/setup-dialog';
import { SlotPanel } from './components/slot-panel';
import { toCsv } from './engine/saved';
import { isoDay, weekLabel } from './engine/time';
import { RosterStore } from './roster-store';

@Component({
  selector: 'app-root',
  imports: [Icon, PersonPanel, ResultPanel, RosterGrid, SetupDialog, SlotPanel],
  templateUrl: './app.html',
  host: {
    '(document:keydown)': 'onKey($event)',
    '(window:beforeprint)': 'paper(true)',
    '(window:afterprint)': 'paper(false)',
  },
})
export class App {
  protected readonly store = inject(RosterStore);
  protected readonly setup = signal(false);
  protected readonly label = computed(() => weekLabel(this.store.week()));
  protected readonly planned = computed(() => Object.keys(this.store.plan().assign).length > 0);
  protected readonly ready = computed(
    () => this.store.roster().people.length > 0 && this.store.slots().length > 0,
  );

  constructor() {
    effect((onCleanup) => {
      if (!this.store.notice()) return;
      const timer = setTimeout(() => this.store.notice.set(''), 5000);
      onCleanup(() => clearTimeout(timer));
    });
  }

  protected onKey(e: KeyboardEvent) {
    if (this.setup()) return;
    const typing = (e.target as HTMLElement).closest?.('input:not([type=checkbox]), select');
    if (e.key === 'Escape') this.store.selection.set(null);
    else if ((e.ctrlKey || e.metaKey) && !typing && /^[zy]$/i.test(e.key)) {
      e.preventDefault();
      if (e.key.toLowerCase() === 'y' || e.shiftKey) this.store.redo();
      else this.store.undo();
    }
  }

  protected toggleTheme() {
    const dark = document.documentElement.classList.toggle('dark');
    try {
      localStorage.setItem('handover:theme', dark ? 'dark' : 'light');
    } catch {
      // Without storage the choice lasts until the page is closed.
    }
  }

  protected download() {
    // The mark at the start tells Excel that the file is UTF-8.
    const blob = new Blob(['\ufeff' + toCsv(this.store.roster(), this.store.week())], {
      type: 'text/csv',
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `shifts-${isoDay(this.store.week())}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  /** Paper is always light. */
  private wasDark = false;
  protected paper(on: boolean) {
    const { classList } = document.documentElement;
    if (on) this.wasDark = classList.contains('dark');
    classList.toggle('dark', !on && this.wasDark);
  }

  protected print() {
    window.print();
  }
}
