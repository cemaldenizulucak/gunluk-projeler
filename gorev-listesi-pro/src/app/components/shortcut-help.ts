import { ChangeDetectionStrategy, Component, output } from '@angular/core';
import { SHORTCUT_HELP } from '../lib/shortcuts';
import { Modal } from './modal';

@Component({
  selector: 'app-shortcut-help',
  imports: [Modal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-modal heading="Keyboard shortcuts" (closed)="closed.emit()">
      <dl class="grid gap-2 text-sm">
        @for (s of help; track s.label) {
          <div class="flex items-center justify-between gap-4 border-b border-slate-100 pb-2 last:border-0 dark:border-slate-800">
            <dt class="text-slate-600 dark:text-slate-300">{{ s.label }}</dt>
            <dd class="flex shrink-0 gap-1">
              @for (k of s.keys; track k) { <kbd class="kbd">{{ k }}</kbd> }
            </dd>
          </div>
        }
      </dl>
      <p class="mt-4 text-xs text-slate-500 dark:text-slate-400">
        Quick add understands <code>!high</code> <code>!2</code> · <code>&#64;today</code> <code>&#64;fri</code> <code>&#64;+3</code> <code>&#64;2026-12-31</code> · <code>#tag</code>
      </p>
    </app-modal>
  `,
})
export class ShortcutHelp {
  readonly closed = output<void>();
  protected readonly help = SHORTCUT_HELP;
}
