import { Component, computed, inject, signal } from '@angular/core';
import { AccountForm } from './components/account-form';
import { BreakdownPanel, WhatIf } from './components/breakdown-panel';
import { EdgePanel } from './components/edge-panel';
import { EquityChart } from './components/equity-chart';
import { ImportDialog } from './components/import-dialog';
import { MonthCalendar } from './components/month-calendar';
import { RHistogram } from './components/r-histogram';
import { TradeForm } from './components/trade-form';
import { TradeTable } from './components/trade-table';
import { toCsv } from './engine/csv';
import type { Trade } from './engine/trade';
import { money } from './format';
import { JournalStore, localToday } from './journal-store';
import { KEYS } from './storage';

type View = 'review' | 'trades';
type Dialog = { name: 'trade'; trade: Trade | null } | { name: 'import' } | { name: 'account' };

@Component({
  selector: 'app-root',
  imports: [
    AccountForm,
    BreakdownPanel,
    EdgePanel,
    EquityChart,
    ImportDialog,
    MonthCalendar,
    RHistogram,
    TradeForm,
    TradeTable,
    WhatIf,
  ],
  templateUrl: './app.html',
  host: { '(document:keydown)': 'onKey($event)' },
})
export class App {
  readonly store = inject(JournalStore);
  readonly view = signal<View>('review');
  readonly dialog = signal<Dialog | null>(null);
  readonly dark = signal(document.documentElement.classList.contains('dark'));
  readonly start = computed(() => money(this.store.startBalance(), this.store.currency()));
  readonly openCount = computed(() => this.store.filtered().length - this.store.closed().length);

  readonly periods = [
    { label: '30 days', days: 30 },
    { label: '90 days', days: 90 },
  ];

  readonly dialogTrade = computed(() => {
    const d = this.dialog();
    return d?.name === 'trade' ? d.trade : null;
  });

  addTrade() {
    this.dialog.set({ name: 'trade', trade: null });
  }

  editTrade(trade: Trade) {
    this.dialog.set({ name: 'trade', trade });
  }

  showDay(day: string) {
    this.store.setFilter({ from: day, to: day });
    this.view.set('trades');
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

  exportCsv() {
    const url = URL.createObjectURL(
      new Blob(['\uFEFF', toCsv(this.store.filtered())], { type: 'text/csv' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = `trades-${localToday()}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    this.store.message.set(`${this.store.filtered().length} trades exported.`);
  }

  onKey(e: KeyboardEvent) {
    const typing = (e.target as HTMLElement).closest?.(
      'input:not([type=checkbox]), textarea, select',
    );
    if (this.dialog() || typing) return;
    const key = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && !e.altKey && (key === 'z' || key === 'y')) {
      e.preventDefault();
      if (key === 'y' || e.shiftKey) this.store.redo();
      else this.store.undo();
    } else if (key === 'n' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      this.addTrade();
    }
  }
}
