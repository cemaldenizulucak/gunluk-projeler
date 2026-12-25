import {
  Component,
  computed,
  inject,
  input,
  type OnInit,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import {
  cleanTags,
  netOf,
  problems,
  riskOf,
  type Side,
  type Trade,
  type TradeDraft,
} from '../engine/trade';
import { money, percent, rText, tone } from '../format';
import { JournalStore, localToday } from '../journal-store';
import { Modal } from './modal';

type Field = keyof TradeDraft;

@Component({
  selector: 'app-trade-form',
  imports: [Modal, ReactiveFormsModule],
  template: `
    <app-modal #modal [heading]="trade() ? 'Edit trade' : 'Add trade'" (closed)="closed.emit()">
      <form
        class="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-6"
        novalidate
        [formGroup]="form"
        (ngSubmit)="save()"
      >
        @for (f of fields; track f.id) {
          <div [class]="f.span">
            <label class="mb-1 block text-sm font-medium" [attr.for]="'trade-' + f.id">
              {{ f.label }}
              @if (f.optional) {
                <span class="font-normal text-muted">optional</span>
              }
            </label>
            @switch (f.type) {
              @case ('side') {
                <select class="field" [id]="'trade-' + f.id" formControlName="side">
                  <option value="long">Long</option>
                  <option value="short">Short</option>
                </select>
              }
              @case ('number') {
                <input
                  class="field num"
                  type="number"
                  step="any"
                  inputmode="decimal"
                  [id]="'trade-' + f.id"
                  [formControlName]="f.id"
                  [attr.aria-invalid]="!!error(f.id)"
                  [attr.aria-describedby]="error(f.id) ? 'error-' + f.id : null"
                />
              }
              @default {
                <input
                  class="field"
                  autocomplete="off"
                  [type]="f.type"
                  [id]="'trade-' + f.id"
                  [formControlName]="f.id"
                  [attr.list]="f.id === 'symbol' ? 'symbols' : null"
                  [attr.aria-invalid]="!!error(f.id)"
                  [attr.aria-describedby]="error(f.id) ? 'error-' + f.id : null"
                />
              }
            }
            @if (error(f.id); as e) {
              <p class="mt-1 text-sm text-loss" [id]="'error-' + f.id">{{ e }}</p>
            }
          </div>
        }
        <datalist id="symbols">
          @for (s of store.symbols(); track s) {
            <option [value]="s"></option>
          }
        </datalist>

        <dl
          class="num col-span-full flex flex-wrap gap-x-8 gap-y-2 rounded-md bg-hover px-4 py-3"
          aria-live="polite"
          data-testid="preview"
        >
          @for (p of preview(); track p.label) {
            <div>
              <dt class="text-xs text-muted">{{ p.label }}</dt>
              <dd class="font-semibold" [class]="p.tone">{{ p.value }}</dd>
            </div>
          }
        </dl>

        <div class="col-span-full mt-1 flex justify-end gap-2">
          <button type="button" class="btn" (click)="modal.close()">Cancel</button>
          <button type="submit" class="btn btn-main">
            {{ trade() ? 'Save trade' : 'Add trade' }}
          </button>
        </div>
      </form>
    </app-modal>
  `,
})
export class TradeForm implements OnInit {
  readonly store = inject(JournalStore);
  readonly trade = input<Trade | null>(null);
  readonly closed = output<void>();
  private readonly modal = viewChild.required<Modal>('modal');

  readonly fields: { id: Field; label: string; type: string; span: string; optional?: boolean }[] =
    [
      { id: 'symbol', label: 'Symbol', type: 'text', span: 'sm:col-span-2' },
      { id: 'side', label: 'Side', type: 'side', span: 'sm:col-span-2' },
      { id: 'qty', label: 'Size', type: 'number', span: 'sm:col-span-2' },
      { id: 'entry', label: 'Entry price', type: 'number', span: 'sm:col-span-2' },
      { id: 'stop', label: 'Stop', type: 'number', span: 'sm:col-span-2', optional: true },
      { id: 'exit', label: 'Exit price', type: 'number', span: 'sm:col-span-2', optional: true },
      {
        id: 'openedAt',
        label: 'Entry time',
        type: 'datetime-local',
        span: 'col-span-2 sm:col-span-3',
      },
      {
        id: 'closedAt',
        label: 'Exit time',
        type: 'datetime-local',
        span: 'col-span-2 sm:col-span-3',
        optional: true,
      },
      { id: 'fees', label: 'Fees', type: 'number', span: 'sm:col-span-3' },
      { id: 'pointValue', label: 'Value of 1 point', type: 'number', span: 'sm:col-span-3' },
      {
        id: 'tags',
        label: 'Tags, separated by commas',
        type: 'text',
        span: 'col-span-full',
        optional: true,
      },
      { id: 'note', label: 'Note', type: 'text', span: 'col-span-full', optional: true },
    ];

  private readonly text = (value = '') => new FormControl(value, { nonNullable: true });
  private readonly number = (value: number | null = null) => new FormControl<number | null>(value);

  readonly form = new FormGroup({
    symbol: this.text(),
    side: new FormControl<Side>('long', { nonNullable: true }),
    qty: this.number(),
    entry: this.number(),
    stop: this.number(),
    exit: this.number(),
    openedAt: this.text(`${localToday()}T09:00`),
    closedAt: this.text(),
    fees: this.number(0),
    pointValue: this.number(1),
    tags: this.text(),
    note: this.text(),
  });

  private readonly submitted = signal(false);
  private readonly changes = toSignal(this.form.valueChanges);

  private readonly draft = computed<TradeDraft>(() => {
    this.changes();
    const v = this.form.getRawValue();
    return {
      symbol: v.symbol.trim().toUpperCase(),
      side: v.side,
      qty: v.qty ?? NaN,
      entry: v.entry ?? NaN,
      stop: v.stop,
      exit: v.exit,
      openedAt: v.openedAt.slice(0, 16),
      closedAt: v.closedAt.slice(0, 16) || null,
      fees: v.fees ?? NaN,
      pointValue: v.pointValue ?? NaN,
      tags: cleanTags(v.tags.split(',')),
      note: v.note.trim(),
    };
  });
  private readonly found = computed(() => problems(this.draft()));

  /** Shown once the field was visited, or after a first try to save. */
  error(id: Field): string | undefined {
    return this.submitted() || this.form.controls[id].touched ? this.found()[id] : undefined;
  }

  readonly preview = computed(() => {
    const t = this.draft();
    const found = this.found();
    const cur = this.store.currency();
    const sized = !found.qty && !found.entry && !found.pointValue;
    const risk = sized && !found.stop ? riskOf(t) : null;
    const net = sized && !found.fees && t.exit !== null && t.exit > 0 ? netOf(t, t.exit) : null;
    const r = net !== null && risk ? net / risk : null;
    return [
      {
        label: 'At risk',
        value:
          risk === null
            ? '–'
            : `${money(risk, cur)} (${percent(risk / this.store.startBalance(), 1)} of start)`,
        tone: '',
      },
      { label: 'Net result', value: net === null ? '–' : money(net, cur, true), tone: tone(net) },
      { label: 'In R', value: rText(r), tone: tone(r) },
    ];
  });

  ngOnInit() {
    const t = this.trade();
    if (t)
      this.form.setValue({
        symbol: t.symbol,
        side: t.side,
        qty: t.qty,
        entry: t.entry,
        stop: t.stop,
        exit: t.exit,
        openedAt: t.openedAt,
        closedAt: t.closedAt ?? '',
        fees: t.fees,
        pointValue: t.pointValue,
        tags: t.tags.join(', '),
        note: t.note,
      });
  }

  save() {
    this.submitted.set(true);
    const bad = this.fields.find((f) => this.found()[f.id]);
    if (bad) {
      document.getElementById(`trade-${bad.id}`)?.focus();
      return;
    }
    const t = this.trade();
    if (t) this.store.update(t.id, this.draft());
    else this.store.add(this.draft());
    this.modal().close();
  }
}
