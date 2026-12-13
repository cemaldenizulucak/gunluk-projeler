import { Component, computed, inject, signal } from '@angular/core';
import { ConverterStore } from '../converter.store';
import { currencyName, formatMoney, formatRate, plainNumber } from '../lib/money';
import { formatDay } from '../lib/series';
import { CurrencySelect } from './currency-select';

@Component({
  selector: 'app-converter-card',
  imports: [CurrencySelect],
  template: `
    <section class="card" aria-labelledby="converter-title">
      <div class="mb-4 flex items-center justify-between gap-2">
        <h2 id="converter-title" class="card-title !mb-0">Convert</h2>
        <button
          type="button"
          class="btn"
          data-testid="favorite"
          [attr.aria-pressed]="s.isFavorite()"
          [disabled]="s.from() === s.to()"
          (click)="s.toggleFavorite()"
          title="Save pair (F)"
        >
          <span aria-hidden="true" [class.text-amber-500]="s.isFavorite()">{{
            s.isFavorite() ? '★' : '☆'
          }}</span>
          {{ s.isFavorite() ? 'Saved' : 'Save pair' }}
        </button>
      </div>

      <div class="grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-end">
        <div class="sm:col-span-3">
          <label
            for="amount"
            class="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400"
            >Amount</label
          >
          <input
            id="amount"
            class="field w-full py-3 text-2xl font-semibold tabular-nums"
            inputmode="decimal"
            autocomplete="off"
            spellcheck="false"
            [value]="s.amountText()"
            (input)="s.amountText.set($any($event.target).value)"
            [attr.aria-invalid]="!!error()"
            [attr.aria-describedby]="error() ? 'amount-error' : null"
            placeholder="0.00"
          />
          @if (error(); as e) {
            <p id="amount-error" class="mt-1 text-sm text-rose-600 dark:text-rose-400" role="alert">
              {{ e }}
            </p>
          }
        </div>
        <app-currency-select
          inputId="from"
          label="From"
          [value]="s.from()"
          [codes]="s.codes()"
          (changed)="s.from.set($event)"
        />
        <button
          type="button"
          class="btn mx-auto h-11 w-11 !rounded-full !p-0 text-lg"
          aria-label="Swap currencies"
          title="Swap (S)"
          (click)="s.swap()"
        >
          <span aria-hidden="true" class="sm:hidden">⇅</span
          ><span aria-hidden="true" class="hidden sm:inline">⇄</span>
        </button>
        <app-currency-select
          inputId="to"
          label="To"
          [value]="s.to()"
          [codes]="s.codes()"
          (changed)="s.to.set($event)"
        />
      </div>

      <div
        class="mt-5 rounded-xl bg-indigo-50 p-4 dark:bg-indigo-500/10"
        aria-live="polite"
        data-testid="result-box"
      >
        @if (s.latest.isLoading() && !s.table()) {
          <div
            class="h-9 w-2/3 animate-pulse rounded bg-indigo-200/70 dark:bg-indigo-400/20"
            aria-label="Loading rates"
          ></div>
          <div
            class="mt-2 h-4 w-1/2 animate-pulse rounded bg-indigo-200/60 dark:bg-indigo-400/20"
          ></div>
        } @else if (s.result() !== undefined) {
          <p class="text-sm text-slate-600 dark:text-slate-300">{{ fromMoney() }} =</p>
          <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <p
              class="text-3xl font-bold tracking-tight tabular-nums sm:text-4xl"
              data-testid="result"
            >
              {{ toMoney() }}
            </p>
            <button type="button" class="btn !py-1 text-xs" (click)="copy()">
              {{ copyLabel() }}
            </button>
          </div>
          <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">{{ toName() }}</p>
          <p
            class="mt-3 text-sm tabular-nums text-slate-700 dark:text-slate-200"
            data-testid="rate-line"
          >
            1 {{ s.from() }} = {{ fmtRate(s.rate()!) }} {{ s.to() }}
            <span class="mx-1 text-slate-400">·</span>
            1 {{ s.to() }} = {{ fmtRate(s.inverse()!) }} {{ s.from() }}
          </p>
        } @else if (s.table()) {
          <p class="text-slate-500 dark:text-slate-400">Type an amount to convert.</p>
        } @else {
          <p class="text-slate-500 dark:text-slate-400">Rates are not loaded yet.</p>
        }
      </div>

      @if (s.table(); as t) {
        <p class="mt-3 text-xs text-slate-500 dark:text-slate-400" data-testid="as-of">
          European Central Bank reference rates from {{ day(t.date) }}. Updated on working days
          around 16:00 CET.
        </p>
        @if (t.stale) {
          <div
            class="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200"
            role="status"
            data-testid="stale"
          >
            <span>Offline: showing saved rates from {{ day(t.date) }}.</span>
            <button type="button" class="btn !py-1 text-xs" (click)="s.latest.reload()">
              Try again
            </button>
          </div>
        }
      } @else if (s.latest.status() === 'error') {
        <div
          class="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-900 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-200"
          role="alert"
          data-testid="latest-error"
        >
          <span>{{ s.latest.error()?.message }}</span>
          <button type="button" class="btn !py-1 text-xs" (click)="s.latest.reload()">Retry</button>
        </div>
      }
    </section>
  `,
})
export class ConverterCard {
  protected readonly s = inject(ConverterStore);
  protected readonly copyLabel = signal('Copy');
  protected readonly fmtRate = formatRate;
  protected readonly day = (iso: string) => formatDay(iso, true);

  protected readonly error = computed(() => {
    const a = this.s.amount();
    return a.ok ? null : a.error;
  });
  protected readonly fromMoney = computed(() => {
    const a = this.s.amount();
    return a.ok ? formatMoney(a.value, this.s.from()) : '';
  });
  protected readonly toMoney = computed(() => {
    const r = this.s.result();
    return r === undefined ? '' : formatMoney(r, this.s.to());
  });
  protected readonly toName = computed(() => currencyName(this.s.to()));

  async copy(): Promise<void> {
    const r = this.s.result();
    if (r === undefined) return;
    try {
      await navigator.clipboard.writeText(plainNumber(r));
      this.copyLabel.set('Copied');
    } catch {
      this.copyLabel.set('Copy failed');
    }
    setTimeout(() => this.copyLabel.set('Copy'), 1500);
  }
}
