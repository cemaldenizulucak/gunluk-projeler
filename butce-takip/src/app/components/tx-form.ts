import { ChangeDetectionStrategy, Component, ElementRef, effect, inject, input, output, signal, viewChild } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { Transaction, TxType, categoriesFor, centsToInput, isIsoDate, parseAmount } from '../lib/ledger';

const amountValidator = (c: AbstractControl<string>): ValidationErrors | null =>
  !c.value?.trim() ? { required: true } : parseAmount(c.value) === null ? { amount: true } : null;

const dateValidator =
  (max: string) =>
  (c: AbstractControl<string>): ValidationErrors | null =>
    !isIsoDate(c.value) ? { date: true } : c.value > max ? { future: true } : null;

@Component({
  selector: 'app-tx-form',
  imports: [ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form [formGroup]="form" (ngSubmit)="submit()" novalidate class="space-y-3" aria-labelledby="form-title">
      <div class="flex items-center justify-between gap-2">
        <h2 id="form-title" class="card-title !mb-0">{{ editing() ? 'Edit transaction' : 'New transaction' }}</h2>
        <span class="hidden text-xs text-slate-500 sm:inline dark:text-slate-400"><kbd class="kbd">N</kbd> to focus</span>
      </div>

      <div class="grid grid-cols-2 rounded-lg bg-slate-100 p-1 dark:bg-slate-800" role="radiogroup" aria-label="Type">
        @for (t of types; track t.value) {
          <label class="seg text-center">
            <input type="radio" class="sr-only" formControlName="type" [value]="t.value" [attr.value]="t.value" (change)="typeChanged()" />
            {{ t.label }}
          </label>
        }
      </div>

      <div class="grid grid-cols-2 gap-3">
        <div>
          <label class="label" for="amount">Amount</label>
          <input #amount id="amount" class="field tabular-nums" formControlName="amount" inputmode="decimal" placeholder="0.00"
            autocomplete="off" [attr.aria-invalid]="showError('amount')" aria-describedby="amount-err" />
          @if (showError('amount')) {
            <p id="amount-err" class="err">{{ form.controls.amount.hasError('required') ? 'Enter an amount.' : 'Use a positive number, max 2 decimals.' }}</p>
          }
        </div>
        <div>
          <label class="label" for="date">Date</label>
          <input id="date" type="date" class="field" formControlName="date" [max]="today()" [attr.aria-invalid]="showError('date')" aria-describedby="date-err" />
          @if (showError('date')) {
            <p id="date-err" class="err">{{ form.controls.date.hasError('future') ? 'Date cannot be in the future.' : 'Pick a valid date.' }}</p>
          }
        </div>
      </div>

      <div>
        <label class="label" for="category">Category</label>
        <select id="category" class="field" formControlName="category">
          @for (c of categories(); track c) {
            <option [value]="c">{{ c }}</option>
          }
        </select>
      </div>

      <div>
        <label class="label" for="note">Note <span class="font-normal text-slate-400">(optional)</span></label>
        <input id="note" class="field" formControlName="note" maxlength="80" placeholder="e.g. Weekly groceries" autocomplete="off" />
      </div>

      <div class="flex gap-2 pt-1">
        <button type="submit" class="btn-primary flex-1">{{ editing() ? 'Save changes' : 'Add ' + form.controls.type.value }}</button>
        @if (editing()) {
          <button type="button" class="btn-ghost" (click)="cancel()">Cancel</button>
        }
      </div>
    </form>
  `,
})
export class TxForm {
  readonly today = input.required<string>();
  readonly editing = input<Transaction | null>(null);
  readonly saved = output<{ tx: Omit<Transaction, 'id'>; id?: string }>();
  readonly cancelled = output<void>();

  protected readonly types: { value: TxType; label: string }[] = [
    { value: 'expense', label: 'Expense' },
    { value: 'income', label: 'Income' },
  ];

  private readonly amountEl = viewChild.required<ElementRef<HTMLInputElement>>('amount');
  private readonly submitted = signal(false);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    type: ['expense' as TxType],
    amount: ['', amountValidator],
    date: ['', Validators.required],
    category: ['Groceries'],
    note: [''],
  });

  protected readonly categories = signal<readonly string[]>(categoriesFor('expense'));

  constructor() {
    // Date rules depend on the `today` input, so wire them once it is known.
    effect(() => {
      const today = this.today();
      const date = this.form.controls.date;
      date.setValidators(dateValidator(today));
      if (!date.value) date.setValue(today);
      date.updateValueAndValidity();
    });
    // Load the transaction being edited into the form (or reset when editing ends).
    effect(() => {
      const tx = this.editing();
      if (tx) {
        this.categories.set(categoriesFor(tx.type));
        this.form.setValue({ type: tx.type, amount: centsToInput(tx.amount), date: tx.date, category: tx.category, note: tx.note });
        this.focus();
      } else {
        this.reset();
      }
    });
  }

  focus() {
    queueMicrotask(() => this.amountEl().nativeElement.focus());
  }

  protected typeChanged() {
    const list = categoriesFor(this.form.controls.type.value);
    this.categories.set(list);
    if (!list.includes(this.form.controls.category.value)) this.form.controls.category.setValue(list[0]);
  }

  protected showError(name: 'amount' | 'date'): boolean {
    const c = this.form.controls[name];
    return c.invalid && (c.touched || this.submitted());
  }

  protected submit() {
    this.submitted.set(true);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    this.saved.emit({
      tx: { type: v.type, amount: parseAmount(v.amount)!, date: v.date, category: v.category, note: v.note.trim() },
      id: this.editing()?.id,
    });
    if (!this.editing()) this.reset(v.date, v.type);
  }

  protected cancel() {
    this.cancelled.emit();
  }

  private reset(date = this.today(), type: TxType = 'expense') {
    this.submitted.set(false);
    const list = categoriesFor(type);
    this.categories.set(list);
    this.form.reset({ type, amount: '', date, category: list[0] === 'Housing' ? 'Groceries' : list[0], note: '' });
  }
}
