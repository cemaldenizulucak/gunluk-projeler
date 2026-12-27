import { afterNextRender, Component, ElementRef, input, output, viewChild } from '@angular/core';

/** A native dialog: the browser keeps the focus inside and gives it back when it closes. */
@Component({
  selector: 'app-modal',
  template: `
    <dialog
      #dialog
      class="m-auto max-h-[92dvh] w-[min(94vw,var(--w))] rounded-xl border border-line bg-surface p-0 text-ink shadow-2xl backdrop:bg-black/45"
      [style.--w]="width()"
      [attr.aria-label]="heading()"
      (close)="closed.emit()"
    >
      <header
        class="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-surface px-5 py-3"
      >
        <h2 class="text-lg font-semibold">{{ heading() }}</h2>
        <button type="button" class="btn w-9 px-0" aria-label="Close" (click)="close()">✕</button>
      </header>
      <div class="p-5"><ng-content /></div>
    </dialog>
  `,
})
export class Modal {
  readonly heading = input.required<string>();
  readonly width = input('34rem');
  readonly closed = output<void>();
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    afterNextRender(() => this.dialog().nativeElement.showModal());
  }

  close() {
    this.dialog().nativeElement.close();
  }
}
