import {
  Component,
  computed,
  inject,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { readTable, type DateOrder, type Decimal } from '../engine/csv';
import {
  FIELDS,
  guessKind,
  guessMapping,
  guessReading,
  mergeInto,
  missingFields,
  readTrades,
  type Mapping,
  type RowKind,
} from '../engine/import';
import { netOf } from '../engine/trade';
import { money, plain, timeText, tone } from '../format';
import { JournalStore } from '../journal-store';
import { Modal } from './modal';

const MAX_BYTES = 10_000_000;
const SHOWN = 5;

/** Fills as a broker writes them: newest first, semicolons, decimal commas, negative commission. */
const EXAMPLE = `Date/Time;Symbol;Action;Quantity;Price;Commission
22.12.2026 16:41;ACME;Sell;150;41,90;-1,50
22.12.2026 15:02;ACME;Sell;50;41,35;-1,00
22.12.2026 14:47;ACME;Buy;100;40,55;-1,00
22.12.2026 14:31;ACME;Buy;100;40,80;-1,00
21.12.2026 17:20;GLOBEX;Buy;80;112,40;-1,00
21.12.2026 15:36;GLOBEX;Sell;200;114,10;-2,00
21.12.2026 14:58;GLOBEX;Buy;120;113,25;-1,20
18.12.2026 16:05;ACME;Sell;100;39,10;-1,00
18.12.2026 14:33;ACME;Buy;100;39,75;-1,00
`;

/** Excel's "Unicode text" is UTF-16; everything else is read as UTF-8. */
export function decode(bytes: Uint8Array): string {
  const encoding =
    bytes[0] === 0xff && bytes[1] === 0xfe
      ? 'utf-16le'
      : bytes[0] === 0xfe && bytes[1] === 0xff
        ? 'utf-16be'
        : 'utf-8';
  return new TextDecoder(encoding).decode(bytes);
}

@Component({
  selector: 'app-import-dialog',
  imports: [Modal],
  template: `
    <app-modal #modal heading="Import trades" width="52rem" (closed)="closed.emit()">
      @if (!table()) {
        <label
          class="flex cursor-pointer flex-col items-center gap-1 rounded-lg border-2 border-dashed border-line px-4 py-8 text-center focus-within:border-gain hover:bg-hover"
          (dragover)="$event.preventDefault()"
          (drop)="drop($event)"
        >
          <span class="font-semibold">Choose a CSV file or drop it here</span>
          <span class="hint"
            >From a broker, a spreadsheet or another journal. It stays in this browser.</span
          >
          <input
            class="sr-only"
            type="file"
            accept=".csv,.tsv,.txt,text/csv"
            (change)="choose($event)"
          />
        </label>
        <label class="mt-4 block text-sm font-medium" for="paste"
          >Or paste rows, with the header</label
        >
        <textarea
          id="paste"
          class="field mt-1 h-28 py-2 font-mono text-xs"
          spellcheck="false"
          #paste
        ></textarea>
        @if (error()) {
          <p class="mt-2 text-sm text-loss" role="alert">{{ error() }}</p>
        }
        <div class="mt-3 flex flex-wrap items-center justify-between gap-3">
          <button type="button" class="link" (click)="paste.value = example; load(example)">
            Try an example broker file
          </button>
          <button type="button" class="btn btn-main" (click)="load(paste.value)">Read rows</button>
        </div>
      } @else {
        <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span class="text-sm font-medium" id="kind">Each row is</span>
          <div class="seg" role="group" aria-labelledby="kind">
            <button
              type="button"
              [attr.aria-pressed]="kind() === 'trades'"
              (click)="kind.set('trades')"
            >
              a finished trade
            </button>
            <button
              type="button"
              [attr.aria-pressed]="kind() === 'fills'"
              (click)="kind.set('fills')"
            >
              a single order
            </button>
          </div>
          <button type="button" class="link ml-auto" (click)="text.set('')">
            Use another file
          </button>
        </div>
        @if (kind() === 'fills') {
          <p class="hint mt-2">
            Orders are joined into trades: a trade runs from the first order until the position is
            flat again. The file should start when you had no open position.
          </p>
        }

        <div class="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          @for (f of fields(); track f.id) {
            <label class="text-sm">
              <span class="mb-1 block font-medium"
                >{{ f.label }}
                @if (!f.required) {
                  <span class="font-normal text-muted">optional</span>
                }
              </span>
              <select
                class="field"
                [attr.aria-invalid]="f.required && !(f.id in mapping())"
                (change)="map(f.id, $any($event.target).value)"
              >
                <option value="" [selected]="!(f.id in mapping())">Not in file</option>
                @for (h of table()!.headers; track $index) {
                  <option [value]="$index" [selected]="mapping()[f.id] === $index">{{ h }}</option>
                }
              </select>
            </label>
          }
          <label class="text-sm">
            <span class="mb-1 block font-medium">Decimals</span>
            <select class="field" (change)="decimal.set($any($event.target).value)">
              <option value="." [selected]="decimal() === '.'">1,234.56</option>
              <option value="," [selected]="decimal() === ','">1.234,56</option>
            </select>
          </label>
          <label class="text-sm">
            <span class="mb-1 block font-medium">Dates</span>
            <select class="field" (change)="order.set($any($event.target).value)">
              <option value="dmy" [selected]="order() === 'dmy'">Day first</option>
              <option value="mdy" [selected]="order() === 'mdy'">Month first</option>
            </select>
          </label>
        </div>
        @if (!guess().certain) {
          <p class="mt-3 text-sm font-medium" role="note">
            Every date in this file can be read both ways (3/4 is March 4 or April 3). Check the
            dates below.
          </p>
        }

        <div class="mt-5 border-t border-line pt-4" aria-live="polite">
          @if (missing().length) {
            <p class="font-medium">Choose a column for: {{ missing() }}.</p>
          } @else if (result(); as r) {
            <p class="font-medium" data-testid="import-summary">{{ outcome() }}</p>
            @if (r.drafts.length) {
              <div class="mt-3 overflow-x-auto">
                <table class="num w-full text-sm whitespace-nowrap">
                  <thead class="text-left text-muted">
                    <tr class="*:pr-4 *:pb-1 *:font-medium">
                      <th>Entry</th>
                      <th>Symbol</th>
                      <th>Side</th>
                      <th class="text-right">Size</th>
                      <th class="text-right">In</th>
                      <th class="text-right">Out</th>
                      <th class="text-right">Net</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (d of sample(); track $index) {
                      <tr class="border-t border-line *:py-1.5 *:pr-4">
                        <td>{{ d.time }}</td>
                        <td class="font-medium">{{ d.symbol }}</td>
                        <td>{{ d.side }}</td>
                        <td class="text-right">{{ d.qty }}</td>
                        <td class="text-right">{{ d.entry }}</td>
                        <td class="text-right">{{ d.exit }}</td>
                        <td class="text-right font-medium" [class]="d.tone">{{ d.net }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
              @if (r.drafts.length > sample().length) {
                <p class="hint mt-1">and {{ r.drafts.length - sample().length }} more</p>
              }
            }
            @if (r.issues.length) {
              <details class="mt-3 text-sm" [open]="r.issues.length <= 5">
                <summary class="cursor-pointer font-medium">
                  {{ r.issues.length }} {{ r.issues.length === 1 ? 'row needs' : 'rows need' }} a
                  look
                </summary>
                <ul class="mt-1 max-h-40 overflow-y-auto">
                  @for (i of r.issues; track $index) {
                    <li class="py-0.5">
                      <span class="num text-muted"
                        >Line {{ i.line }}{{ i.skipped ? ', skipped' : '' }}:</span
                      >
                      {{ i.message }}
                    </li>
                  }
                </ul>
              </details>
            }
          }
        </div>
        <div class="mt-5 flex justify-end gap-2">
          <button type="button" class="btn" (click)="modal.close()">Cancel</button>
          <button type="button" class="btn btn-main" [disabled]="!count()" (click)="save()">
            {{
              count()
                ? 'Import ' + count() + (count() === 1 ? ' trade' : ' trades')
                : 'Nothing to import'
            }}
          </button>
        </div>
      }
    </app-modal>
  `,
})
export class ImportDialog {
  private readonly store = inject(JournalStore);
  readonly closed = output<void>();
  private readonly modal = viewChild.required<Modal>('modal');
  readonly example = EXAMPLE;

  readonly text = signal('');
  readonly error = signal('');
  readonly table = computed(() => (this.text() ? readTable(this.text()) : null));

  /** Each choice starts as a guess and is guessed again only when something above it changes. */
  readonly kind = linkedSignal<RowKind>(() => guessKind(this.table()?.headers ?? []));
  readonly mapping = linkedSignal<Mapping>(() =>
    guessMapping(this.table()?.headers ?? [], this.kind()),
  );
  readonly guess = computed(() =>
    guessReading(this.table() ?? { headers: [], rows: [] }, this.mapping()),
  );
  readonly decimal = linkedSignal<Decimal>(() => this.guess().decimal);
  readonly order = linkedSignal<DateOrder>(() => this.guess().order);

  readonly fields = computed(() => FIELDS[this.kind()]);
  readonly missing = computed(() =>
    missingFields(this.mapping(), this.kind())
      .map((f) => f.label.toLowerCase())
      .join(', '),
  );
  readonly result = computed(() => {
    const table = this.table();
    if (!table || this.missing()) return null;
    return readTrades(table, this.kind(), this.mapping(), {
      decimal: this.decimal(),
      order: this.order(),
    });
  });
  private readonly merge = computed(() =>
    mergeInto(this.store.importBase(), this.result()?.drafts ?? []),
  );
  readonly count = computed(() => this.merge().added.length + this.merge().closing.length);

  readonly outcome = computed(() => {
    const { added, closing, duplicates } = this.merge();
    const open = added.filter((d) => d.closedAt === null).length;
    const parts = [`${added.length} new${open ? ` (${open} still open)` : ''}`];
    if (closing.length) parts.push(`${closing.length} that close an open position`);
    if (duplicates) parts.push(`${duplicates} already in your journal, not added again`);
    return `Trades found: ${parts.join(', ')}.`;
  });

  readonly sample = computed(() =>
    (this.result()?.drafts ?? []).slice(0, SHOWN).map((d) => {
      const net = d.exit === null ? null : netOf(d, d.exit);
      return {
        time: timeText(d.openedAt),
        symbol: d.symbol,
        side: d.side,
        qty: plain(d.qty),
        entry: plain(d.entry),
        exit: d.exit === null ? 'open' : plain(d.exit),
        net: net === null ? '–' : money(net, this.store.currency(), true),
        tone: tone(net),
      };
    }),
  );

  load(text: string) {
    const table = readTable(text);
    this.error.set(
      !text.trim()
        ? 'There is nothing to read yet.'
        : !table
          ? 'No columns found. The first row should name the columns, separated by commas, semicolons or tabs.'
          : !table.rows.length
            ? 'There is a header, but no rows below it.'
            : '',
    );
    this.text.set(this.error() ? '' : text);
  }

  private async read(file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_BYTES) {
      this.error.set('This file is larger than 10 MB. Export a shorter period.');
      return;
    }
    try {
      this.load(decode(new Uint8Array(await file.arrayBuffer())));
    } catch {
      this.error.set('The file could not be read.');
    }
  }

  choose(e: Event) {
    const input = e.target as HTMLInputElement;
    void this.read(input.files?.[0]);
    input.value = '';
  }

  drop(e: DragEvent) {
    e.preventDefault();
    void this.read(e.dataTransfer?.files[0]);
  }

  map(field: string, column: string) {
    this.mapping.update((m) => {
      const next = { ...m };
      if (column === '') delete next[field];
      else next[field] = Number(column);
      return next;
    });
  }

  save() {
    this.store.importTrades(this.merge());
    this.modal().close();
  }
}
