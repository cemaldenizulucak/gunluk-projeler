import {
  Component,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
  DestroyRef,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormArray,
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { CURRENCIES, Currency, LIMITS, LoanState, parseState } from '../../lib/state';
import { ExtraMode } from '../../lib/loan';

type LumpGroup = FormGroup<{
  month: FormControl<number | null>;
  amount: FormControl<number | null>;
}>;

/** Lump-sum months and the extra start month must fall inside the loan term. */
const withinTerm: ValidatorFn = (group: AbstractControl): ValidationErrors | null => {
  const years = group.get('years')?.value as number | null;
  if (!years) return null;
  const months = years * 12;
  const errors: ValidationErrors = {};
  const from = group.get('extraFrom')?.value as number | null;
  if (from && from > months) errors['extraFromAfterEnd'] = { months };
  const lumps = (group.get('lumpSums') as FormArray<LumpGroup>).controls;
  lumps.forEach((l, i) => {
    const m = l.controls.month.value;
    if (m && m > months) errors['lumpAfterEnd'] = { index: i, months };
  });
  return Object.keys(errors).length ? errors : null;
};

@Component({
  selector: 'app-loan-form',
  imports: [ReactiveFormsModule],
  templateUrl: './loan-form.html',
})
export class LoanForm implements OnInit {
  readonly initial = input.required<LoanState>();
  readonly changed = output<LoanState>();
  readonly validity = output<boolean>();

  readonly currencies = CURRENCIES;
  readonly limits = LIMITS;
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  readonly form = this.fb.group(
    {
      principal: this.fb.control<number | null>(null, [
        Validators.required,
        Validators.min(LIMITS.principal.min),
        Validators.max(LIMITS.principal.max),
      ]),
      annualRate: this.fb.control<number | null>(null, [
        Validators.required,
        Validators.min(LIMITS.annualRate.min),
        Validators.max(LIMITS.annualRate.max),
      ]),
      years: this.fb.control<number | null>(null, [
        Validators.required,
        Validators.min(LIMITS.years.min),
        Validators.max(LIMITS.years.max),
        Validators.pattern(/^\d+$/),
      ]),
      startMonth: this.fb.control('', [
        Validators.required,
        Validators.pattern(/^\d{4}-(0[1-9]|1[0-2])$/),
      ]),
      currency: this.fb.control<Currency>('USD'),
      monthlyExtra: this.fb.control<number | null>(0, [
        Validators.min(0),
        Validators.max(LIMITS.monthlyExtra.max),
      ]),
      extraFrom: this.fb.control<number | null>(1, [
        Validators.required,
        Validators.min(1),
        Validators.pattern(/^\d+$/),
      ]),
      mode: this.fb.control<ExtraMode>('shorten'),
      lumpSums: this.fb.array<LumpGroup>([]),
    },
    { validators: withinTerm },
  );

  /** Bumped on every value/status change so the template's computed error lists refresh (zoneless). */
  private readonly tick = signal(0);
  readonly termMonths = computed(() => {
    this.tick();
    const y = this.form.controls.years.value;
    return y && y > 0 ? y * 12 : null;
  });

  get lumps(): FormArray<LumpGroup> {
    return this.form.controls.lumpSums;
  }

  ngOnInit(): void {
    this.load(this.initial(), false);
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.emit());
  }

  /** Replace the whole form (loading a scenario or a share link). */
  load(s: LoanState, emit = true): void {
    this.lumps.clear({ emitEvent: false });
    for (const l of s.lumpSums)
      this.lumps.push(this.lumpGroup(l.month, l.amount), { emitEvent: false });
    this.form.setValue(
      {
        principal: s.principal,
        annualRate: s.annualRate,
        years: s.years,
        startMonth: s.startMonth,
        currency: s.currency,
        monthlyExtra: s.monthlyExtra,
        extraFrom: s.extraFrom,
        mode: s.mode,
        lumpSums: s.lumpSums.map((l) => ({ month: l.month, amount: l.amount })),
      },
      { emitEvent: emit },
    );
    this.tick.update((t) => t + 1);
  }

  addLump(): void {
    if (this.lumps.length >= LIMITS.maxLumps) return;
    const months = this.termMonths() ?? 12;
    const last = this.lumps.controls.at(-1)?.controls.month.value ?? 0;
    this.lumps.push(this.lumpGroup(Math.min(last + 12, months), 10_000));
    queueMicrotask(() => document.getElementById(`lump-month-${this.lumps.length - 1}`)?.focus());
  }

  removeLump(i: number): void {
    this.lumps.removeAt(i);
    queueMicrotask(() => document.getElementById('add-lump')?.focus());
  }

  /** First error message for a control, shown under the field and linked with aria-describedby. */
  error(
    name: 'principal' | 'annualRate' | 'years' | 'startMonth' | 'monthlyExtra' | 'extraFrom',
  ): string | null {
    this.tick();
    const c = this.form.controls[name];
    const groupErrors = this.form.errors;
    if (name === 'extraFrom' && groupErrors?.['extraFromAfterEnd'])
      return `Must be within the ${groupErrors['extraFromAfterEnd'].months}-month term.`;
    if (!c.errors) return null;
    const label = {
      principal: 'Loan amount',
      annualRate: 'Interest rate',
      years: 'Term',
      startMonth: 'First payment',
      monthlyExtra: 'Extra payment',
      extraFrom: 'Start month',
    }[name];
    if (c.errors['required']) return `${label} is required.`;
    if (c.errors['min'])
      return `${label} must be at least ${c.errors['min'].min.toLocaleString('en-US')}.`;
    if (c.errors['max'])
      return `${label} must be at most ${c.errors['max'].max.toLocaleString('en-US')}.`;
    if (c.errors['pattern'])
      return name === 'startMonth' ? 'Pick a month.' : `${label} must be a whole number.`;
    return `${label} is not valid.`;
  }

  lumpError(i: number): string | null {
    this.tick();
    const g = this.lumps.at(i);
    if (!g) return null;
    const { month, amount } = g.controls;
    if (month.errors?.['required'] || amount.errors?.['required'])
      return 'Month and amount are required.';
    if (month.errors) return 'Month must be a whole number of 1 or more.';
    if (amount.errors)
      return `Amount must be between ${LIMITS.lumpAmount.min} and ${LIMITS.lumpAmount.max.toLocaleString('en-US')}.`;
    const months = this.termMonths();
    if (months && month.value && month.value > months)
      return `Month must be within the ${months}-month term.`;
    return null;
  }

  private lumpGroup(month: number, amount: number): LumpGroup {
    return this.fb.group({
      month: this.fb.control<number | null>(month, [
        Validators.required,
        Validators.min(1),
        Validators.pattern(/^\d+$/),
      ]),
      amount: this.fb.control<number | null>(amount, [
        Validators.required,
        Validators.min(LIMITS.lumpAmount.min),
        Validators.max(LIMITS.lumpAmount.max),
      ]),
    });
  }

  private emit(): void {
    this.tick.update((t) => t + 1);
    const state = this.form.valid ? parseState(this.form.getRawValue()) : null;
    this.validity.emit(state !== null);
    if (state) this.changed.emit(state);
  }
}
