import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { convert, crossRate, currencyCodes, parseAmount } from './lib/money';
import {
  DEFAULT_FAVORITES,
  Pair,
  isFavorite,
  parseFavorites,
  parseHash,
  serializeHash,
  toggleFavorite,
} from './lib/pairs';
import { RANGES, RangeId, isRange, startDate, stats, todayIso } from './lib/series';
import { RatesService } from './rates.service';
import { KEYS, read, write } from './storage';

function initialState(): { from: string; to: string; amount: string } {
  const fallback = { from: 'USD', to: 'EUR', amount: '100' };
  let last: Partial<typeof fallback> = {};
  try {
    last = parseHash(`#/${JSON.parse(read(KEYS.last) ?? '""')}`);
  } catch {
    /* ignore broken saved state */
  }
  const fromUrl = typeof location === 'undefined' ? {} : parseHash(location.hash);
  return { ...fallback, ...last, ...fromUrl };
}

@Injectable({ providedIn: 'root' })
export class ConverterStore {
  private readonly api = inject(RatesService);
  private readonly start = initialState();

  readonly amountText = signal(this.start.amount);
  readonly from = signal(this.start.from);
  readonly to = signal(this.start.to);
  readonly favorites = signal<Pair[]>(parseFavorites(read(KEYS.favorites)) ?? DEFAULT_FAVORITES);
  readonly range = signal<RangeId>(((r) => (isRange(r) ? r : '1M'))(read(KEYS.range)));

  /** Latest ECB reference rates (base EUR). Every pair is a cross rate from this one table. */
  readonly latest = rxResource({ stream: () => this.api.latest() });

  readonly table = computed(() => (this.latest.hasValue() ? this.latest.value() : undefined));
  readonly codes = computed(() => {
    const t = this.table();
    return t ? currencyCodes(t) : [];
  });
  readonly amount = computed(() => parseAmount(this.amountText()));
  readonly rate = computed(() => {
    const t = this.table();
    return t ? crossRate(t, this.from(), this.to()) : undefined;
  });
  readonly inverse = computed(() => {
    const r = this.rate();
    return r ? 1 / r : undefined;
  });
  readonly result = computed(() => {
    const a = this.amount();
    const r = this.rate();
    return a.ok && r !== undefined ? convert(a.value, r) : undefined;
  });
  readonly pair = computed<Pair>(() => ({ from: this.from(), to: this.to() }));
  readonly isFavorite = computed(() => isFavorite(this.favorites(), this.pair()));

  readonly history = rxResource({
    params: () => {
      const days = RANGES.find((r) => r.id === this.range())?.days ?? 30;
      return { from: this.from(), to: this.to(), start: startDate(todayIso(), days) };
    },
    stream: ({ params }) => this.api.history(params.from, params.to, params.start),
  });
  readonly points = computed(() => (this.history.hasValue() ? this.history.value() : []));
  readonly stats = computed(() => stats(this.points()));

  constructor() {
    // A shared link or old save may name a currency the ECB no longer lists: fall back gracefully.
    effect(() => {
      const codes = this.codes();
      if (codes.length === 0) return;
      if (!codes.includes(this.from())) this.from.set(codes.includes('USD') ? 'USD' : codes[0]);
      if (!codes.includes(this.to())) this.to.set(codes.includes('EUR') ? 'EUR' : codes[0]);
    });
    effect(() => write(KEYS.favorites, JSON.stringify(this.favorites())));
    effect(() => write(KEYS.range, this.range()));
    effect(() => {
      const hash = serializeHash({ from: this.from(), to: this.to(), amount: this.amountText() });
      write(KEYS.last, JSON.stringify(hash.slice(2)));
      if (typeof history !== 'undefined' && location.hash !== hash)
        history.replaceState(null, '', hash);
    });
  }

  setPair(from: string, to: string): void {
    this.from.set(from);
    this.to.set(to);
  }

  swap(): void {
    this.setPair(this.to(), this.from());
  }

  toggleFavorite(): void {
    this.favorites.update((list) => toggleFavorite(list, this.pair()));
  }

  removeFavorite(p: Pair): void {
    this.favorites.update((list) => list.filter((f) => !(f.from === p.from && f.to === p.to)));
  }

  rateFor(from: string, to: string): number | undefined {
    const t = this.table();
    return t ? crossRate(t, from, to) : undefined;
  }
}
