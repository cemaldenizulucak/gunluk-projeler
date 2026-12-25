import { Component, inject, output, signal, viewChild } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { JournalStore } from '../journal-store';
import { CURRENCIES } from '../storage';
import { Modal } from './modal';

@Component({
  selector: 'app-account-form',
  imports: [Modal, ReactiveFormsModule],
  template: `
    <app-modal #modal heading="Account" width="26rem" (closed)="closed.emit()">
      <form class="grid gap-4" novalidate [formGroup]="form" (ngSubmit)="save()">
        <div>
          <label class="mb-1 block text-sm font-medium" for="start"
            >Balance before the first trade</label
          >
          <input
            id="start"
            class="field num"
            type="number"
            step="any"
            min="0"
            inputmode="decimal"
            formControlName="startBalance"
            [attr.aria-invalid]="submitted() && form.invalid"
            aria-describedby="start-error"
          />
          <p id="start-error" class="mt-1 text-sm text-loss">
            @if (submitted() && form.invalid) {
              Enter an amount above 0.
            }
          </p>
        </div>
        <div>
          <label class="mb-1 block text-sm font-medium" for="currency">Currency</label>
          <select id="currency" class="field" formControlName="currency">
            @for (c of currencies; track c) {
              <option [value]="c">{{ c }}</option>
            }
          </select>
          <p class="hint mt-1">Changes the symbol only. Amounts are not converted.</p>
        </div>
        <div class="flex justify-end gap-2">
          <button type="button" class="btn" (click)="modal.close()">Cancel</button>
          <button type="submit" class="btn btn-main">Save account</button>
        </div>
      </form>
    </app-modal>
  `,
})
export class AccountForm {
  private readonly store = inject(JournalStore);
  readonly closed = output<void>();
  readonly currencies = CURRENCIES;
  readonly submitted = signal(false);
  private readonly modal = viewChild.required<Modal>('modal');
  readonly form = new FormGroup({
    startBalance: new FormControl<number | null>(this.store.startBalance(), [
      Validators.required,
      Validators.min(0.01),
    ]),
    currency: new FormControl(this.store.currency(), { nonNullable: true }),
  });

  save() {
    this.submitted.set(true);
    const { startBalance, currency } = this.form.getRawValue();
    if (this.form.invalid || startBalance === null) return;
    this.store.setAccount(startBalance, currency);
    this.modal().close();
  }
}
