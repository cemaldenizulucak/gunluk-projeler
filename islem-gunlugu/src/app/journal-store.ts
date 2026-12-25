import { computed, DestroyRef, effect, inject, Injectable, signal } from '@angular/core';
import { biggestLeaks, breakdown, without, type Dimension } from './engine/breakdown';
import type { Merge } from './engine/import';
import { SAMPLE_BALANCE, sampleTrades } from './engine/sample';
import { edgeOf, equityCurve, maxDrawdown, rValues, summarize } from './engine/stats';
import { addDays, closedTrades, type Trade, type TradeDraft } from './engine/trade';
import { KEYS, parseJournal, type Currency, type Journal } from './storage';

export interface Filters {
  /** Days, `YYYY-MM-DD`, by the date a trade was closed. Empty means no limit. */
  from: string;
  to: string;
  symbol: string;
  side: '' | 'long' | 'short';
  tag: string;
}

const NO_FILTERS: Filters = { from: '', to: '', symbol: '', side: '', tag: '' };
const HISTORY = 50;

export function localToday(): string {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
const withIds = (drafts: readonly TradeDraft[]): Trade[] =>
  drafts.map((d) => ({ ...d, id: newId() }));
const plural = (n: number) => (n === 1 ? '1 trade' : `${n} trades`);

const sampleJournal = (): Journal => ({
  trades: withIds(sampleTrades(localToday())),
  startBalance: SAMPLE_BALANCE,
  currency: 'USD',
  sample: true,
});

@Injectable({ providedIn: 'root' })
export class JournalStore {
  private readonly journal = signal<Journal>(sampleJournal());
  private readonly past = signal<Journal[]>([]);
  private readonly future = signal<Journal[]>([]);
  /** What this tab last wrote or read, so that its own change does not come back as news. */
  private lastSaved = '';

  readonly filters = signal<Filters>(NO_FILTERS);
  readonly dimension = signal<Dimension>('tag');
  /** Ids of the groups that the what-if leaves out. */
  readonly leftOut = signal<ReadonlySet<string>>(new Set());
  readonly message = signal('');
  readonly saveFailed = signal(false);

  readonly trades = computed(() => this.journal().trades);
  readonly startBalance = computed(() => this.journal().startBalance);
  readonly currency = computed(() => this.journal().currency);
  readonly isSample = computed(() => this.journal().sample);
  readonly canUndo = computed(() => this.past().length > 0);
  readonly canRedo = computed(() => this.future().length > 0);

  readonly allClosed = computed(() => closedTrades(this.trades()));
  readonly symbols = computed(() => [...new Set(this.trades().map((t) => t.symbol))].sort());
  readonly tags = computed(() => [...new Set(this.trades().flatMap((t) => t.tags))].sort());

  readonly filtered = computed(() => {
    const f = this.filters();
    return this.trades().filter((t) => {
      const day = (t.closedAt ?? t.openedAt).slice(0, 10);
      return (
        (!f.from || day >= f.from) &&
        (!f.to || day <= f.to) &&
        (!f.symbol || t.symbol === f.symbol) &&
        (!f.side || t.side === f.side) &&
        (!f.tag || t.tags.includes(f.tag))
      );
    });
  });
  readonly isFiltered = computed(() => Object.values(this.filters()).some(Boolean));

  /** Balance at the start of the chart: earlier trades count when only the date limits the view. */
  readonly chartStart = computed(() => {
    const { from } = this.filters();
    if (!from) return this.startBalance();
    const before = this.allClosed().filter((c) => c.closedAt.slice(0, 10) < from);
    const balance = this.startBalance() + before.reduce((sum, c) => sum + c.net, 0);
    return balance > 0 ? balance : this.startBalance();
  });

  readonly closed = computed(() => closedTrades(this.filtered()));
  readonly summary = computed(() => summarize(this.closed()));
  readonly edge = computed(() => edgeOf(rValues(this.closed())));
  readonly curve = computed(() => equityCurve(this.closed(), this.chartStart()));
  readonly drawdown = computed(() => maxDrawdown(this.curve(), this.chartStart()));
  readonly groups = computed(() => breakdown(this.closed(), this.dimension()));
  readonly leaks = computed(() => biggestLeaks(this.closed()));

  readonly whatIf = computed(() => {
    if (!this.leftOut().size) return null;
    const closed = without(this.closed(), this.leftOut());
    const curve = equityCurve(closed, this.chartStart());
    return {
      removed: this.closed().length - closed.length,
      summary: summarize(closed),
      edge: edgeOf(rValues(closed)),
      curve,
      drawdown: maxDrawdown(curve, this.chartStart()),
    };
  });

  constructor() {
    try {
      const raw = localStorage.getItem(KEYS.journal);
      const saved = parseJournal(raw);
      if (saved) {
        this.journal.set(saved.journal);
        if (saved.dropped) {
          // Keep the original next to it: a trade we cannot read may still matter to its owner.
          localStorage.setItem(`${KEYS.journal}:backup`, raw!);
          this.message.set(`${plural(saved.dropped)} could not be read. A backup copy was kept.`);
        }
      } else if (raw) {
        localStorage.setItem(`${KEYS.journal}:backup`, raw);
        this.message.set('Your saved journal could not be read. A backup copy was kept.');
      }
    } catch {
      this.saveFailed.set(true);
    }

    effect(() => {
      const text = JSON.stringify(this.journal());
      if (text === this.lastSaved) return;
      try {
        localStorage.setItem(KEYS.journal, text);
        this.lastSaved = text;
        this.saveFailed.set(false);
      } catch {
        this.saveFailed.set(true);
      }
    });

    effect((onCleanup) => {
      if (!this.message()) return;
      const timer = setTimeout(() => this.message.set(''), 7000);
      onCleanup(() => clearTimeout(timer));
    });

    // Another tab saved: show that version, otherwise the next save here would undo it.
    const onStorage = (e: StorageEvent) => {
      if (e.key !== KEYS.journal) return;
      const saved = parseJournal(e.newValue);
      if (!saved) return;
      this.lastSaved = e.newValue!;
      this.journal.set(saved.journal);
      this.past.set([]);
      this.future.set([]);
    };
    window.addEventListener('storage', onStorage);
    inject(DestroyRef).onDestroy(() => window.removeEventListener('storage', onStorage));
  }

  private commit(next: Journal, message: string) {
    this.past.update((p) => [...p.slice(1 - HISTORY), this.journal()]);
    this.future.set([]);
    this.show(next);
    this.message.set(message);
  }

  /** Rules and filters that point at something that is gone would hide trades without a visible reason. */
  private show(next: Journal) {
    this.journal.set(next);
    this.filters.update((f) => ({
      ...f,
      symbol: this.symbols().includes(f.symbol) ? f.symbol : '',
      tag: this.tags().includes(f.tag) ? f.tag : '',
    }));
    const exists = (id: string) =>
      (!id.startsWith('tag:') || id === 'tag:' || this.tags().includes(id.slice(4))) &&
      (!id.startsWith('symbol:') || this.symbols().includes(id.slice(7)));
    this.leftOut.update((ids) => new Set([...ids].filter(exists)));
  }

  undo() {
    const previous = this.past().at(-1);
    if (!previous) return;
    this.past.update((p) => p.slice(0, -1));
    this.future.update((f) => [...f, this.journal()]);
    this.show(previous);
    this.message.set('Undone.');
  }

  redo() {
    const next = this.future().at(-1);
    if (!next) return;
    this.future.update((f) => f.slice(0, -1));
    this.past.update((p) => [...p, this.journal()]);
    this.show(next);
    this.message.set('Done again.');
  }

  /** Your own first trades take the place of the example ones. */
  private base(): Journal {
    const j = this.journal();
    return j.sample ? { ...j, trades: [], sample: false } : j;
  }

  add(draft: TradeDraft) {
    const replaced = this.isSample() ? ' The sample trades are gone.' : '';
    const base = this.base();
    this.commit(
      { ...base, trades: [...base.trades, ...withIds([draft])] },
      `Trade added.${replaced}`,
    );
  }

  update(id: string, draft: TradeDraft) {
    const j = this.journal();
    this.commit(
      { ...j, trades: j.trades.map((t) => (t.id === id ? { ...draft, id } : t)) },
      'Trade saved.',
    );
  }

  remove(ids: ReadonlySet<string>) {
    const j = this.journal();
    this.commit(
      { ...j, trades: j.trades.filter((t) => !ids.has(t.id)) },
      `${plural(ids.size)} deleted.`,
    );
  }

  /** The trades that an import would be compared with. */
  readonly importBase = computed(() => (this.isSample() ? [] : this.trades()));

  importTrades({ added, closing }: Merge) {
    const base = this.base();
    const closed = new Map(closing.map((c) => [c.id, c.draft]));
    const trades = base.trades.map((t) => {
      const draft = closed.get(t.id);
      // The file knows the exit. The journal knows what its owner wrote down.
      return draft
        ? {
            ...t,
            exit: draft.exit,
            closedAt: draft.closedAt,
            fees: draft.fees,
            stop: t.stop ?? draft.stop,
          }
        : t;
    });
    this.commit(
      { ...base, trades: [...trades, ...withIds(added)] },
      `${plural(added.length + closing.length)} imported.`,
    );
    this.resetView();
  }

  setAccount(startBalance: number, currency: Currency) {
    this.commit({ ...this.journal(), startBalance, currency }, 'Account saved.');
  }

  clear() {
    this.commit({ ...this.journal(), trades: [], sample: false }, 'Journal emptied.');
    this.resetView();
  }

  loadSample() {
    this.commit(sampleJournal(), 'Sample trades loaded.');
    this.resetView();
  }

  setFilter(patch: Partial<Filters>) {
    this.filters.update((f) => ({ ...f, ...patch }));
  }

  lastDays(days: number) {
    this.setFilter({ from: addDays(localToday(), 1 - days), to: '' });
  }

  resetFilters() {
    this.filters.set(NO_FILTERS);
  }

  private resetView() {
    this.resetFilters();
    this.leftOut.set(new Set());
  }

  toggleLeftOut(id: string) {
    this.leftOut.update((ids) => {
      const next = new Set(ids);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  clearLeftOut() {
    this.leftOut.set(new Set());
  }
}
