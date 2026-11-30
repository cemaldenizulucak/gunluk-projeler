import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormArray,
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import {
  CURRENCIES,
  CurrencyCode,
  DiscountType,
  Invoice,
  InvoiceStatus,
  LineItem,
  STATUSES,
  emptyItem,
  formatMoney,
  lineAmount,
} from '../lib/invoice';

type ItemForm = FormGroup<{
  description: FormControl<string>;
  quantity: FormControl<number>;
  unitPrice: FormControl<number>;
  taxRate: FormControl<number>;
}>;

const MAX_LOGO_BYTES = 300 * 1024;

/** Due date may not be before the issue date. */
export function dueAfterIssue(group: AbstractControl): ValidationErrors | null {
  const issue = group.get('issueDate')?.value as string | undefined;
  const due = group.get('dueDate')?.value as string | undefined;
  return issue && due && due < issue ? { dueBeforeIssue: true } : null;
}

@Component({
  selector: 'app-invoice-form',
  imports: [ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './invoice-form.html',
})
export class InvoiceForm {
  /** Invoice to load into the form. Set it again to replace the form contents. */
  readonly invoice = input.required<Invoice>();
  /** Emits the current values on every edit (drives the live preview and autosave). */
  readonly changed = output<Invoice>();

  readonly currencies = CURRENCIES;
  readonly statuses = STATUSES;
  readonly submitted = signal(false);
  readonly logoError = signal<string | null>(null);

  private readonly fb = inject(NonNullableFormBuilder);
  private id = '';
  private updatedAt = '';

  private party() {
    return this.fb.group({
      name: ['', Validators.required],
      email: ['', Validators.email],
      address: [''],
    });
  }

  readonly form = this.fb.group(
    {
      number: ['', Validators.required],
      status: this.fb.control<InvoiceStatus>('draft'),
      issueDate: ['', Validators.required],
      dueDate: ['', Validators.required],
      currency: this.fb.control<CurrencyCode>('USD'),
      from: this.party(),
      to: this.party(),
      items: this.fb.array<ItemForm>([]),
      discountType: this.fb.control<DiscountType>('percent'),
      discountValue: [0, Validators.min(0)],
      shipping: [0, Validators.min(0)],
      notes: [''],
      logo: new FormControl<string | null>(null),
    },
    { validators: dueAfterIssue },
  );

  get items(): FormArray<ItemForm> {
    return this.form.controls.items;
  }

  constructor() {
    effect(() => this.load(this.invoice()));
    this.form.valueChanges
      .pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe(() => this.changed.emit(this.value()));
  }

  private itemGroup(item: LineItem): ItemForm {
    return this.fb.group({
      description: [item.description, Validators.required],
      quantity: [item.quantity, [Validators.required, Validators.min(0.01)]],
      unitPrice: [item.unitPrice, [Validators.required, Validators.min(0)]],
      taxRate: [item.taxRate, [Validators.min(0), Validators.max(100)]],
    });
  }

  private load(invoice: Invoice): void {
    this.id = invoice.id;
    this.updatedAt = invoice.updatedAt;
    this.submitted.set(false);
    this.logoError.set(null);
    this.items.clear({ emitEvent: false });
    invoice.items.forEach((item) => this.items.push(this.itemGroup(item), { emitEvent: false }));
    const { items: _items, id: _id, updatedAt: _u, ...rest } = invoice;
    this.form.reset(rest);
  }

  /** Current form values as an Invoice. Cleared number inputs count as 0. */
  value(): Invoice {
    const v = this.form.getRawValue();
    return {
      ...v,
      id: this.id,
      updatedAt: this.updatedAt,
      items: v.items.map((i) => ({
        description: i.description.trim(),
        quantity: Number(i.quantity) || 0,
        unitPrice: Number(i.unitPrice) || 0,
        taxRate: Number(i.taxRate) || 0,
      })),
      discountValue: Number(v.discountValue) || 0,
      shipping: Number(v.shipping) || 0,
    };
  }

  /** Validates for saving. Returns null and shows the errors when something is missing. */
  submit(): Invoice | null {
    this.submitted.set(true);
    this.form.markAllAsTouched();
    return this.form.valid && this.items.length > 0 ? this.value() : null;
  }

  addItem(): void {
    this.items.push(this.itemGroup(emptyItem()));
    // Focus the new description field so keyboard users can keep typing.
    queueMicrotask(() =>
      document.getElementById(`item-desc-${this.items.length - 1}`)?.focus(),
    );
  }

  duplicateItem(index: number): void {
    this.items.insert(index + 1, this.itemGroup(this.items.at(index).getRawValue()));
  }

  removeItem(index: number): void {
    this.items.removeAt(index);
  }

  lineTotal(index: number): string {
    const raw = this.items.at(index).getRawValue();
    const amount = lineAmount({
      ...raw,
      quantity: Number(raw.quantity) || 0,
      unitPrice: Number(raw.unitPrice) || 0,
    });
    return formatMoney(amount, this.form.controls.currency.value);
  }

  showError(control: AbstractControl): boolean {
    return control.invalid && (control.touched || this.submitted());
  }

  onLogo(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    const file = inputEl.files?.[0];
    inputEl.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      this.logoError.set('Please choose an image file (PNG, JPG, SVG).');
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      this.logoError.set('Logo is too large. Keep it under 300 KB.');
      return;
    }
    this.logoError.set(null);
    const reader = new FileReader();
    reader.onload = () => this.form.controls.logo.setValue(String(reader.result));
    reader.onerror = () => this.logoError.set('Could not read that file.');
    reader.readAsDataURL(file);
  }

  removeLogo(): void {
    this.form.controls.logo.setValue(null);
  }
}
