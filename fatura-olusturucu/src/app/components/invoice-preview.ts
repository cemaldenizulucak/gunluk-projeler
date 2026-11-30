import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Invoice, calculateTotals, formatDate, formatMoney, isOverdue, lineAmount } from '../lib/invoice';

/** Paper-style invoice. This is the only part of the page that prints (Save as PDF). */
@Component({
  selector: 'app-invoice-preview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let inv = invoice();
    @let t = totals();
    <article
      class="paper mx-auto w-full max-w-[210mm] rounded-xl bg-white p-6 text-slate-800 shadow-lg ring-1 ring-slate-200 sm:p-10 print:max-w-none print:rounded-none print:p-0 print:shadow-none print:ring-0"
      aria-label="Invoice preview"
    >
      <header class="flex flex-wrap items-start justify-between gap-6">
        <div class="min-w-0">
          @if (inv.logo) {
            <img [src]="inv.logo" alt="Company logo" class="mb-3 h-14 max-w-48 object-contain" />
          }
          <p class="text-lg font-semibold">{{ inv.from.name || 'Your company' }}</p>
          <p class="whitespace-pre-line text-sm text-slate-500">{{ inv.from.address }}</p>
          <p class="text-sm text-slate-500">{{ inv.from.email }}</p>
        </div>
        <div class="text-right">
          <p class="text-3xl font-bold tracking-tight text-indigo-600">INVOICE</p>
          <p class="mt-1 font-mono text-sm" data-testid="preview-number">{{ inv.number || '—' }}</p>
          <span class="mt-2 inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase" [class]="badge()">
            {{ overdue() ? 'overdue' : inv.status }}
          </span>
        </div>
      </header>

      <section class="mt-8 grid gap-6 sm:grid-cols-2">
        <div>
          <p class="text-xs font-semibold uppercase tracking-wide text-slate-400">Bill to</p>
          <p class="mt-1 font-medium">{{ inv.to.name || 'Client name' }}</p>
          <p class="whitespace-pre-line text-sm text-slate-500">{{ inv.to.address }}</p>
          <p class="text-sm text-slate-500">{{ inv.to.email }}</p>
        </div>
        <dl class="grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:text-right">
          <dt class="text-slate-400">Issue date</dt>
          <dd>{{ date(inv.issueDate) }}</dd>
          <dt class="text-slate-400">Due date</dt>
          <dd>{{ date(inv.dueDate) }}</dd>
          <dt class="text-slate-400">Amount due</dt>
          <dd class="font-semibold">{{ money(t.total) }}</dd>
        </dl>
      </section>

      <table class="mt-8 w-full text-sm">
        <thead>
          <tr class="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-400">
            <th class="py-2 font-semibold">Description</th>
            <th class="py-2 text-right font-semibold">Qty</th>
            <th class="hidden py-2 text-right font-semibold sm:table-cell print:table-cell">Price</th>
            <th class="hidden py-2 text-right font-semibold sm:table-cell print:table-cell">Tax</th>
            <th class="py-2 text-right font-semibold">Amount</th>
          </tr>
        </thead>
        <tbody>
          @for (item of inv.items; track $index) {
            <tr class="border-b border-slate-100 align-top">
              <td class="py-2 pr-2">{{ item.description || 'Untitled item' }}</td>
              <td class="py-2 text-right tabular-nums">{{ item.quantity }}</td>
              <td class="hidden py-2 text-right tabular-nums sm:table-cell print:table-cell">{{ money(item.unitPrice) }}</td>
              <td class="hidden py-2 text-right tabular-nums sm:table-cell print:table-cell">{{ item.taxRate }}%</td>
              <td class="py-2 text-right tabular-nums">{{ money(line(item)) }}</td>
            </tr>
          } @empty {
            <tr>
              <td colspan="5" class="py-6 text-center text-slate-400">No line items</td>
            </tr>
          }
        </tbody>
      </table>

      <dl class="ml-auto mt-6 w-full max-w-72 space-y-1 text-sm" data-testid="totals">
        <div class="flex justify-between"><dt class="text-slate-500">Subtotal</dt><dd class="tabular-nums">{{ money(t.subtotal) }}</dd></div>
        @if (t.discount > 0) {
          <div class="flex justify-between">
            <dt class="text-slate-500">Discount{{ inv.discountType === 'percent' ? ' (' + inv.discountValue + '%)' : '' }}</dt>
            <dd class="tabular-nums">−{{ money(t.discount) }}</dd>
          </div>
        }
        @for (tax of t.taxes; track tax.rate) {
          <div class="flex justify-between">
            <dt class="text-slate-500">Tax {{ tax.rate }}% on {{ money(tax.base) }}</dt>
            <dd class="tabular-nums">{{ money(tax.amount) }}</dd>
          </div>
        }
        @if (t.shipping > 0) {
          <div class="flex justify-between"><dt class="text-slate-500">Shipping</dt><dd class="tabular-nums">{{ money(t.shipping) }}</dd></div>
        }
        <div class="flex justify-between border-t border-slate-200 pt-2 text-base font-bold">
          <dt>Total</dt>
          <dd class="tabular-nums" data-testid="grand-total">{{ money(t.total) }}</dd>
        </div>
      </dl>

      @if (inv.notes) {
        <footer class="mt-10 border-t border-slate-100 pt-4 text-sm whitespace-pre-line text-slate-500">{{ inv.notes }}</footer>
      }
    </article>
  `,
})
export class InvoicePreview {
  readonly invoice = input.required<Invoice>();

  readonly totals = computed(() => calculateTotals(this.invoice()));
  readonly overdue = computed(() => isOverdue(this.invoice()));
  readonly badge = computed(() => {
    if (this.overdue()) return 'bg-rose-100 text-rose-700';
    switch (this.invoice().status) {
      case 'paid':
        return 'bg-emerald-100 text-emerald-700';
      case 'sent':
        return 'bg-sky-100 text-sky-700';
      default:
        return 'bg-slate-100 text-slate-600';
    }
  });

  money(value: number): string {
    return formatMoney(value, this.invoice().currency);
  }

  date(iso: string): string {
    return formatDate(iso);
  }

  line = lineAmount;
}
