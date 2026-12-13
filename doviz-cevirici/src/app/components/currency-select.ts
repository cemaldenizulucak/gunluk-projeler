import { Component, input, output } from '@angular/core';
import { currencyName } from '../lib/money';

@Component({
  selector: 'app-currency-select',
  template: `
    <label
      [for]="inputId()"
      class="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400"
      >{{ label() }}</label
    >
    <select
      [id]="inputId()"
      class="field w-full py-2.5 text-base font-semibold"
      [value]="value()"
      [disabled]="codes().length === 0"
      (change)="changed.emit($any($event.target).value)"
    >
      @for (code of codes(); track code) {
        <option [value]="code" [selected]="code === value()">{{ code }} · {{ name(code) }}</option>
      } @empty {
        <option [value]="value()">{{ value() }}</option>
      }
    </select>
  `,
})
export class CurrencySelect {
  readonly inputId = input.required<string>();
  readonly label = input.required<string>();
  readonly value = input.required<string>();
  readonly codes = input.required<string[]>();
  readonly changed = output<string>();
  protected readonly name = currencyName;
}
