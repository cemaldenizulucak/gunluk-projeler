import { ChangeDetectionStrategy, Component, DOCUMENT, effect, inject, signal, viewChild } from '@angular/core';
import { InvoiceForm } from './components/invoice-form';
import { InvoiceList } from './components/invoice-list';
import { InvoicePreview } from './components/invoice-preview';
import { InvoiceStore } from './invoice-store';
import { Invoice } from './lib/invoice';

interface Toast {
  text: string;
  tone: 'ok' | 'error';
  undo?: () => void;
}

@Component({
  selector: 'app-root',
  imports: [InvoiceForm, InvoicePreview, InvoiceList],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.html',
  host: { '(document:keydown)': 'onKey($event)' },
})
export class App {
  readonly store = inject(InvoiceStore);
  private readonly doc = inject(DOCUMENT);
  private readonly formCmp = viewChild.required(InvoiceForm);

  /** What the form loads (changes on New / Open / Duplicate). */
  readonly loaded = signal<Invoice>(this.store.loadDraft() ?? this.store.blank());
  /** What the user is typing right now (drives preview and autosave). */
  readonly current = signal<Invoice>(this.loaded());
  readonly view = signal<'edit' | 'preview'>('edit');
  readonly toast = signal<Toast | null>(null);
  private toastTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    effect(() => this.doc.documentElement.classList.toggle('dark', this.store.theme() === 'dark'));
  }

  onChanged(invoice: Invoice): void {
    this.current.set(invoice);
    this.store.saveDraft(invoice);
  }

  save(): void {
    const value = this.formCmp().submit();
    if (!value) {
      this.notify({ text: 'Some fields need attention before saving.', tone: 'error' });
      this.view.set('edit');
      return;
    }
    const saved = this.store.save(value);
    if (this.store.storageError()) {
      this.notify({ text: this.store.storageError()!, tone: 'error' });
      return;
    }
    this.current.set(saved);
    this.notify({ text: `Saved ${saved.number}.`, tone: 'ok' });
  }

  newInvoice(): void {
    this.loaded.set(this.store.blank());
    this.view.set('edit');
  }

  open(invoice: Invoice): void {
    this.loaded.set(structuredClone(invoice));
  }

  duplicate(invoice: Invoice): void {
    const copy = this.store.duplicate(invoice);
    this.loaded.set(copy);
    this.notify({ text: `Copied to ${copy.number} (not saved yet).`, tone: 'ok' });
  }

  remove(invoice: Invoice): void {
    this.store.remove(invoice.id);
    this.notify({
      text: `Deleted ${invoice.number}.`,
      tone: 'ok',
      undo: () => this.store.save(invoice),
    });
  }

  print(): void {
    this.doc.defaultView?.print();
  }

  undo(): void {
    this.toast()?.undo?.();
    this.toast.set(null);
  }

  onKey(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      this.save();
    }
  }

  private notify(toast: Toast): void {
    this.toast.set(toast);
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toast.set(null), toast.undo ? 6000 : 3500);
  }
}
