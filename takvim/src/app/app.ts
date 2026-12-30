import { A11yModule } from '@angular/cdk/a11y';
import { Dialog } from '@angular/cdk/dialog';
import { BreakpointObserver } from '@angular/cdk/layout';
import { Component, computed, DestroyRef, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CalendarStore, View } from './calendar-store';
import { EventPanel } from './components/event-panel';
import { FileDialog } from './components/file-dialog';
import { Icon } from './components/icon';
import { MonthView } from './components/month-view';
import { SideBar } from './components/side-bar';
import { WeekView } from './components/week-view';

const NOTICE_MS = 12_000;

@Component({
  selector: 'app-root',
  imports: [A11yModule, EventPanel, Icon, MonthView, SideBar, WeekView],
  templateUrl: './app.html',
  host: { '(document:keydown)': 'shortcut($event)' },
})
export class App {
  protected readonly store = inject(CalendarStore);
  private readonly dialog = inject(Dialog);
  protected readonly menu = signal(false);
  protected readonly views = computed<{ id: View; label: string }[]>(() => [
    { id: 'day', label: 'Day' },
    { id: 'week', label: this.store.narrow() ? '3 days' : 'Week' },
    { id: 'month', label: 'Month' },
  ]);

  constructor() {
    inject(BreakpointObserver)
      .observe('(max-width: 767px)')
      .pipe(takeUntilDestroyed())
      .subscribe((r) => {
        this.store.narrow.set(r.matches);
        this.menu.set(false);
      });
    const timer = setInterval(() => this.store.now.set(Date.now()), 30_000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
    effect((cleanup) => {
      const notice = this.store.notice();
      if (!notice) return;
      const id = setTimeout(() => this.store.notice.set(null), NOTICE_MS);
      cleanup(() => clearTimeout(id));
    });
    void this.store.load();
  }

  protected openFiles(): void {
    this.menu.set(false);
    this.dialog.open(FileDialog, { ariaLabelledBy: 'files-title' });
  }

  protected toggleTheme(): void {
    const dark = document.documentElement.classList.toggle('dark');
    try {
      localStorage.setItem('standing:theme', dark ? 'dark' : 'light');
    } catch {
      // The theme then lasts until the page is closed.
    }
  }

  protected shortcut(e: KeyboardEvent): void {
    if (this.dialog.openDialogs.length) return;
    const key = e.key.toLowerCase();
    if (key === 'escape') {
      if (this.menu()) this.menu.set(false);
      else if (this.store.draft()) this.store.cancel();
      return;
    }
    const target = e.target as HTMLElement;
    if (target.closest?.('input, select, textarea')) return;
    if ((e.ctrlKey || e.metaKey) && !e.altKey && (key === 'z' || key === 'y')) {
      e.preventDefault();
      if (key === 'y' || e.shiftKey) this.store.redo();
      else this.store.undo();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const run = {
      n: () => this.store.createHere(),
      t: () => this.store.goTo(this.store.today()),
      d: () => this.store.setView('day'),
      w: () => this.store.setView('week'),
      m: () => this.store.setView('month'),
      arrowleft: () => this.store.step(-1),
      arrowright: () => this.store.step(1),
    }[key];
    if (!run) return;
    e.preventDefault();
    run();
  }
}
