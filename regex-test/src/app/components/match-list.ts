import { ChangeDetectionStrategy, Component, ElementRef, computed, input, model, viewChild } from '@angular/core';
import { lineCol, type Match } from '../lib/engine';

/** Keyboard-navigable list of matches plus the selected match's groups. */
@Component({
  selector: 'app-match-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (matches().length === 0) {
      <p class="text-sm text-slate-500 dark:text-slate-400" data-testid="no-matches">{{ emptyText() }}</p>
    } @else {
      <ul
        #list
        role="listbox"
        tabindex="0"
        aria-label="Matches"
        [attr.aria-activedescendant]="'match-' + current()"
        class="max-h-64 overflow-auto rounded-lg border border-slate-200 text-sm focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none dark:border-slate-800"
        (keydown)="onKey($event)"
      >
        @for (m of matches(); track m.index) {
          <li
            role="option"
            [id]="'match-' + m.index"
            [attr.aria-selected]="m.index === current()"
            class="flex cursor-pointer items-baseline gap-3 border-b border-slate-100 px-3 py-1.5 last:border-0 dark:border-slate-800"
            [class.row-on]="m.index === current()"
            (click)="selected.set(m.index)"
          >
            <span class="w-8 shrink-0 text-xs text-slate-400 tabular-nums">#{{ m.index + 1 }}</span>
            <code class="min-w-0 flex-1 truncate font-mono">{{ m.value === '' ? '(empty match)' : m.value }}</code>
            <span class="shrink-0 text-xs text-slate-500 tabular-nums dark:text-slate-400">{{ where(m) }}</span>
          </li>
        }
      </ul>

      @if (active(); as m) {
        <h3 class="mt-4 mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
          Match #{{ m.index + 1 }} · index {{ m.start }}–{{ m.end }}
        </h3>
        @if (m.groups.length === 0) {
          <p class="text-sm text-slate-500 dark:text-slate-400">No capture groups. Wrap part of the pattern in ( ) to capture it.</p>
        } @else {
          <table class="w-full text-left text-sm" data-testid="groups">
            <thead class="text-xs text-slate-500 dark:text-slate-400">
              <tr>
                <th class="py-1 pr-2 font-medium">Group</th>
                <th class="py-1 pr-2 font-medium">Value</th>
                <th class="py-1 font-medium">Span</th>
              </tr>
            </thead>
            <tbody>
              @for (g of m.groups; track g.index) {
                <tr class="border-t border-slate-100 dark:border-slate-800">
                  <td class="py-1 pr-2 whitespace-nowrap">
                    {{ g.index }}@if (g.name) {
                      <span class="ml-1 rounded bg-indigo-100 px-1 text-xs text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">{{ g.name }}</span>
                    }
                  </td>
                  <td class="py-1 pr-2 font-mono break-all">
                    @if (g.value === undefined) {
                      <span class="text-slate-400 italic">not matched</span>
                    } @else {
                      {{ g.value === '' ? '""' : g.value }}
                    }
                  </td>
                  <td class="py-1 text-xs text-slate-500 tabular-nums">{{ g.start < 0 ? '–' : g.start + '–' + g.end }}</td>
                </tr>
              }
            </tbody>
          </table>
        }
      }
    }
  `,
})
export class MatchList {
  readonly matches = input.required<readonly Match[]>();
  readonly text = input.required<string>();
  readonly emptyText = input('No matches.');
  readonly selected = model(0);

  private readonly list = viewChild<ElementRef<HTMLElement>>('list');

  protected readonly current = computed(() => Math.min(this.selected(), this.matches().length - 1));
  protected readonly active = computed(() => this.matches()[this.current()]);

  protected where(m: Match): string {
    const { line, col } = lineCol(this.text(), m.start);
    return `Ln ${line}, Col ${col}`;
  }

  protected onKey(e: KeyboardEvent): void {
    const last = this.matches().length - 1;
    const map: Record<string, number> = {
      ArrowDown: Math.min(last, this.current() + 1),
      ArrowUp: Math.max(0, this.current() - 1),
      Home: 0,
      End: last,
    };
    if (!(e.key in map)) return;
    e.preventDefault();
    this.selected.set(map[e.key]);
    queueMicrotask(() =>
      this.list()?.nativeElement.querySelector(`#match-${this.current()}`)?.scrollIntoView?.({ block: 'nearest' }),
    );
  }
}
