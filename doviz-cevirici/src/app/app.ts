import { Component, inject, signal } from '@angular/core';
import { ConverterStore } from './converter.store';
import { ConverterCard } from './components/converter-card';
import { FavoritesList } from './components/favorites-list';
import { HistoryChart } from './components/history-chart';
import { QuickTable } from './components/quick-table';
import { parseHash } from './lib/pairs';
import { KEYS, write } from './storage';

@Component({
  selector: 'app-root',
  imports: [ConverterCard, HistoryChart, FavoritesList, QuickTable],
  templateUrl: './app.html',
  host: {
    '(document:keydown)': 'shortcut($event)',
    '(window:hashchange)': 'fromHash()',
  },
})
export class App {
  protected readonly s = inject(ConverterStore);
  protected readonly dark = signal(document.documentElement.classList.contains('dark'));

  toggleTheme(): void {
    const next = !this.dark();
    this.dark.set(next);
    document.documentElement.classList.toggle('dark', next);
    write(KEYS.theme, next ? 'dark' : 'light');
  }

  /** A pasted link (#/GBP/TRY/50) updates the app without a reload. */
  fromHash(): void {
    const h = parseHash(location.hash);
    if (h.from) this.s.from.set(h.from);
    if (h.to) this.s.to.set(h.to);
    if (h.amount !== undefined) this.s.amountText.set(h.amount);
  }

  /** "/" focuses the amount, S swaps, F saves the pair. Ignored while typing in a field. */
  shortcut(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'SELECT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable)
    )
      return;
    const k = e.key.toLowerCase();
    if (k === '/') {
      e.preventDefault();
      const input = document.getElementById('amount') as HTMLInputElement | null;
      input?.focus();
      input?.select();
    } else if (k === 's') {
      this.s.swap();
    } else if (k === 'f') {
      this.s.toggleFavorite();
    }
  }
}
