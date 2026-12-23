import { ChangeDetectionStrategy, Component, computed, inject, output } from '@angular/core';
import { EditSession } from '../edit-session';
import { colOf, keyName, rectName, rowOf, type Rect } from '../engine/address';
import { displayValue } from '../engine/format';
import { isFormula } from '../engine/sheet';
import { CellError } from '../engine/values';
import { SheetStore } from '../sheet-store';

const MAX_LINKS = 24;
const MAX_STEPS = 14;

interface Link {
  name: string;
  value: string;
  rect: Rect;
}

/** Explains the selected cell: what it reads, what reads it, and what the last edit recalculated. */
@Component({
  selector: 'app-inspector',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section aria-labelledby="ins-cell">
      <h2 id="ins-cell" class="flex items-baseline justify-between gap-3">
        <span class="text-lg font-semibold">{{ name() }}</span>
        <span
          class="truncate text-sm text-zinc-600 tabular-nums dark:text-zinc-400"
          data-testid="inspector-value"
          >{{ value() || 'empty' }}</span
        >
      </h2>
      @if (formula()) {
        <!-- prettier-ignore -->
        <p class="mt-2 rounded-md bg-zinc-100 px-2 py-1.5 font-mono text-[13px] break-all dark:bg-zinc-800" data-testid="colored-formula">
          @for (part of session.parts(); track $index) {<span [attr.data-ref-text]="part.color">{{ part.text }}</span>}
        </p>
      }
      @if (error(); as message) {
        <p class="mt-2 text-sm text-red-700 dark:text-red-400" data-testid="error-help">
          {{ message }}
        </p>
      }
    </section>

    @for (group of groups(); track group.title) {
      <section>
        <h3 class="text-sm font-semibold">{{ group.title }}</h3>
        @if (group.links.length) {
          <ul class="mt-1.5 flex flex-wrap gap-1.5" [attr.data-testid]="group.id">
            @for (link of group.links; track link.name) {
              <li>
                <button type="button" class="link" (click)="goTo.emit(link.rect)">
                  <span class="font-mono font-medium">{{ link.name }}</span>
                  @if (link.value) {
                    <span class="max-w-28 truncate text-zinc-600 dark:text-zinc-400">{{
                      link.value
                    }}</span>
                  }
                </button>
              </li>
            }
            @if (group.more) {
              <li class="self-center text-xs text-zinc-600 dark:text-zinc-400">
                and {{ group.more }} more
              </li>
            }
          </ul>
        } @else {
          <p class="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{{ group.empty }}</p>
        }
      </section>
    }

    <section>
      <h3 class="text-sm font-semibold">Last recalculation</h3>
      <p class="mt-1 text-sm text-zinc-600 dark:text-zinc-400" data-testid="recalc">
        {{ recalcText() }}
      </p>
      @if (steps().length) {
        <ol
          class="mt-1.5 flex flex-wrap gap-x-1 gap-y-0.5 font-mono text-xs"
          aria-label="Calculation order"
        >
          @for (step of steps(); track step) {
            <li>{{ step }}{{ $last && !moreSteps() ? '' : ' →' }}</li>
          }
          @if (moreSteps()) {
            <li>{{ moreSteps() }} more</li>
          }
        </ol>
      }
    </section>
  `,
  host: { class: 'flex flex-col gap-5' },
})
export class Inspector {
  private readonly store = inject(SheetStore);
  protected readonly session = inject(EditSession);
  readonly goTo = output<Rect>();

  protected readonly name = computed(() => keyName(this.store.activeKey()));
  protected readonly value = computed(() => this.store.display(this.store.activeKey()));
  protected readonly formula = computed(() =>
    isFormula(this.session.edit()?.text ?? this.store.raw(this.store.activeKey())),
  );
  protected readonly error = computed(() => {
    const v = this.store.value(this.store.activeKey());
    return v instanceof CellError ? v.message : null;
  });

  protected readonly groups = computed(() => {
    const key = this.store.activeKey();
    const { cells, ranges } = this.store.precedents(key);
    const reads = [
      ...ranges.map((rect): Link => ({ name: rectName(rect), value: '', rect })),
      ...cells.map((k) => this.link(k)),
    ];
    const unique = [...new Map(reads.map((l) => [l.name, l])).values()];
    const usedBy = this.store.dependents(key).map((k) => this.link(k));
    return [
      {
        id: 'reads',
        title: 'Reads',
        links: unique.slice(0, MAX_LINKS),
        more: Math.max(0, unique.length - MAX_LINKS),
        empty: 'This cell does not use other cells.',
      },
      {
        id: 'used-by',
        title: 'Used by',
        links: usedBy.slice(0, MAX_LINKS),
        more: Math.max(0, usedBy.length - MAX_LINKS),
        empty: 'No formula uses this cell.',
      },
    ];
  });

  protected readonly steps = computed(() =>
    this.store.report().order.slice(0, MAX_STEPS).map(keyName),
  );
  protected readonly moreSteps = computed(() =>
    Math.max(0, this.store.report().order.length - MAX_STEPS),
  );
  protected readonly recalcText = computed(() => {
    const { order, formulas, ms } = this.store.report();
    if (!formulas) return 'Edit a cell to see which formulas run again.';
    const time = ms < 0.1 ? 'under 0.1 ms' : `${ms.toFixed(1)} ms`;
    return `${order.length} of ${formulas} formula${formulas === 1 ? '' : 's'} in ${time}`;
  });

  private link(key: number): Link {
    const r = rowOf(key);
    const c = colOf(key);
    return {
      name: keyName(key),
      value: displayValue(this.store.value(key), this.store.format(key)),
      rect: { r1: r, c1: c, r2: r, c2: c },
    };
  }
}
