import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  inject,
  input,
  output,
} from '@angular/core';

let uid = 0;

/**
 * Accessible modal: role="dialog" + aria-modal, focus moves in on open and back on close,
 * Tab is trapped inside, Escape and the backdrop close it.
 */
@Component({
  selector: 'app-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[2px]" (click)="closed.emit()"></div>
    <div
      class="fixed inset-x-3 top-[8vh] z-50 mx-auto max-h-[84vh] max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
      role="dialog"
      aria-modal="true"
      [attr.aria-labelledby]="titleId"
      (keydown)="onKey($event)"
    >
      <div class="mb-4 flex items-center justify-between gap-3">
        <h2 [id]="titleId" class="text-lg font-semibold">{{ heading() }}</h2>
        <button type="button" class="icon-btn" aria-label="Close" (click)="closed.emit()">✕</button>
      </div>
      <ng-content />
    </div>
  `,
})
export class Modal implements AfterViewInit, OnDestroy {
  readonly heading = input.required<string>();
  readonly closed = output<void>();
  protected readonly titleId = `modal-title-${uid++}`;

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly returnFocus = (typeof document !== 'undefined' ? document.activeElement : null) as HTMLElement | null;

  private focusables(): HTMLElement[] {
    return [
      ...this.host.nativeElement.querySelectorAll<HTMLElement>(
        'input, select, textarea, button, [href], [tabindex]:not([tabindex="-1"])',
      ),
    ].filter((el) => !el.hasAttribute('disabled'));
  }

  ngAfterViewInit() {
    const list = this.focusables();
    // Skip the close button so typing can start straight away.
    (list.find((el) => el.getAttribute('aria-label') !== 'Close') ?? list[0])?.focus();
  }

  ngOnDestroy() {
    this.returnFocus?.focus?.();
  }

  protected onKey(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.stopPropagation();
      this.closed.emit();
      return;
    }
    if (e.key !== 'Tab') return;
    const list = this.focusables();
    if (!list.length) return;
    const first = list[0];
    const last = list[list.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }
}
