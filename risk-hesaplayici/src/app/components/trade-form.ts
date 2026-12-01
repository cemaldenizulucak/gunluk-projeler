import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { finalize } from 'rxjs';
import { PriceService, normalizeSymbol } from '../lib/price';
import { RiskMode, Target, TradeInput, directionOf, formatPrice, validateTrade } from '../lib/risk';
import { CURRENCIES, Draft } from '../plan-store';

type TargetForm = FormGroup<{ price: FormControl<number>; closePct: FormControl<number> }>;

export const MAX_TARGETS = 3;

const num = (v: unknown) => (v === null || v === '' ? NaN : Number(v));

/** Group validator: runs the same pure rules the calculator uses (stop vs entry, target sides, 100 % split). */
export function tradeRules(group: AbstractControl): ValidationErrors | null {
  const v = group.getRawValue() as Record<string, unknown>;
  const input = toInput(v);
  const errors = validateTrade(input);
  return errors.length ? { trade: errors } : null;
}

function toInput(v: Record<string, unknown>): TradeInput {
  return {
    balance: num(v['balance']),
    riskMode: v['riskMode'] as RiskMode,
    riskValue: num(v['riskValue']),
    entry: num(v['entry']),
    stop: num(v['stop']),
    leverage: num(v['leverage']),
    feePct: num(v['feePct']) || 0,
    qtyStep: num(v['qtyStep']) || 0,
    targets: ((v['targets'] as Target[]) ?? []).map((t) => ({
      price: num(t.price),
      closePct: num(t.closePct),
    })),
  };
}

@Component({
  selector: 'app-trade-form',
  imports: [ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './trade-form.html',
})
export class TradeForm {
  /** Draft to load. Setting a new object replaces the form contents. */
  readonly draft = input.required<Draft>();
  /** Every edit, as a draft (invalid numbers come through as NaN; the app validates). */
  readonly changed = output<Draft>();

  readonly currencies = CURRENCIES;
  readonly maxTargets = MAX_TARGETS;
  readonly priceLoading = signal(false);
  readonly priceError = signal<string | null>(null);
  readonly priceInfo = signal<string | null>(null);

  private readonly fb = inject(NonNullableFormBuilder);
  private readonly prices = inject(PriceService);
  private readonly destroyRef = inject(DestroyRef);

  readonly form = this.fb.group(
    {
      symbol: [''],
      currency: ['USD'],
      balance: [0, [Validators.required, Validators.min(0.01)]],
      riskMode: this.fb.control<RiskMode>('percent'),
      riskValue: [0, [Validators.required, Validators.min(0.0001)]],
      entry: [0, [Validators.required, Validators.min(0)]],
      stop: [0, [Validators.required, Validators.min(0)]],
      leverage: [1, [Validators.required, Validators.min(1), Validators.max(200)]],
      feePct: [0, [Validators.min(0), Validators.max(5)]],
      qtyStep: [0, [Validators.min(0)]],
      targets: this.fb.array<TargetForm>([]),
    },
    { validators: tradeRules },
  );

  private readonly value$ = toSignal(this.form.valueChanges, { initialValue: null });
  /** Long or short, read from where the stop sits. */
  readonly direction = computed(() => {
    this.value$();
    const { entry, stop } = this.form.getRawValue();
    return entry > 0 && stop > 0 && entry !== stop
      ? directionOf(Number(entry), Number(stop))
      : null;
  });
  readonly ruleErrors = computed(() => {
    this.value$();
    return (this.form.errors?.['trade'] as string[] | undefined) ?? [];
  });

  get targets() {
    return this.form.controls.targets;
  }

  constructor() {
    effect(() => this.load(this.draft()));
    this.form.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.changed.emit(this.value()));
  }

  private targetGroup(t: Target): TargetForm {
    return this.fb.group({
      price: [t.price, [Validators.required, Validators.min(0)]],
      closePct: [t.closePct, [Validators.required, Validators.min(1), Validators.max(100)]],
    });
  }

  private load(d: Draft): void {
    this.targets.clear({ emitEvent: false });
    d.input.targets.forEach((t) => this.targets.push(this.targetGroup(t), { emitEvent: false }));
    const { targets: _t, ...rest } = d.input;
    this.form.reset({ symbol: d.symbol, currency: d.currency, ...rest });
    this.priceError.set(null);
    this.priceInfo.set(null);
  }

  value(): Draft {
    const v = this.form.getRawValue();
    return {
      symbol: v.symbol,
      currency: v.currency,
      input: toInput(v as unknown as Record<string, unknown>),
    };
  }

  addTarget(): void {
    if (this.targets.length >= MAX_TARGETS) return;
    const { entry, stop } = this.form.getRawValue();
    const dist = Math.abs(entry - stop) || entry * 0.02;
    const sign = stop > entry ? -1 : 1;
    const r = this.targets.length + 1;
    // Next target at the next whole R; split the position evenly between targets.
    const next = Number((entry + sign * dist * (r + 1)).toPrecision(8));
    const share = Math.floor(100 / (this.targets.length + 1));
    this.targets.controls.forEach((c) => c.controls.closePct.setValue(share, { emitEvent: false }));
    this.targets.push(
      this.targetGroup({ price: next, closePct: 100 - share * this.targets.length }),
    );
    queueMicrotask(() =>
      document.getElementById(`target-price-${this.targets.length - 1}`)?.focus(),
    );
  }

  removeTarget(index: number): void {
    this.targets.removeAt(index, { emitEvent: false });
    // Give the removed share to the last remaining target so the split still adds up.
    const used = this.targets.controls.reduce((s, c) => s + Number(c.controls.closePct.value), 0);
    const last = this.targets.at(this.targets.length - 1);
    if (last)
      last.controls.closePct.setValue(Number(last.controls.closePct.value) + (100 - used), {
        emitEvent: false,
      });
    this.form.updateValueAndValidity();
  }

  swapSide(): void {
    // Mirror stop and targets around the entry: turns a long plan into a short one and back.
    const { entry, stop } = this.form.getRawValue();
    const mirror = (p: number) => Number((2 * entry - p).toPrecision(10));
    this.form.controls.stop.setValue(mirror(stop), { emitEvent: false });
    this.targets.controls.forEach((c) =>
      c.controls.price.setValue(mirror(c.controls.price.value), { emitEvent: false }),
    );
    this.form.updateValueAndValidity();
  }

  fetchPrice(): void {
    const symbol = this.form.controls.symbol.value;
    this.priceError.set(null);
    this.priceInfo.set(null);
    this.priceLoading.set(true);
    this.prices
      .lastPrice(symbol)
      .pipe(
        finalize(() => this.priceLoading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (price) => {
          this.form.controls.entry.setValue(price);
          this.priceInfo.set(
            `${normalizeSymbol(symbol)} last price ${formatPrice(price)} set as entry.`,
          );
        },
        error: (err: Error) => this.priceError.set(err.message),
      });
  }

  showError(control: AbstractControl): boolean {
    return control.invalid && control.touched;
  }
}
