import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { Token } from '../lib/explain';

/** The pattern broken into pieces, each with a plain-English meaning. */
@Component({
  selector: 'app-explain-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (tokens().length === 0) {
      <p class="text-sm text-slate-500 dark:text-slate-400">{{ emptyText() }}</p>
    } @else {
      <ol class="space-y-1 text-sm" data-testid="explain">
        @for (t of tokens(); track $index) {
          <li class="flex items-baseline gap-2" [style.padding-left.rem]="t.depth * 1">
            <code class="tok shrink-0" [attr.data-kind]="t.kind">{{ t.raw }}</code>
            <span class="text-slate-600 dark:text-slate-300">{{ t.desc }}</span>
          </li>
        }
      </ol>
    }
  `,
})
export class ExplainPanel {
  readonly tokens = input.required<readonly Token[]>();
  readonly emptyText = input('Type a pattern to see what each part means.');
}
