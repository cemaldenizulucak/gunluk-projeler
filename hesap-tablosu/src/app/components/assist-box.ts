import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { EditSession } from '../edit-session';

/** Function suggestions and the signature of the function being typed. */
@Component({
  selector: 'app-assist-box',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let help = session.assist();
    @if (help?.suggestions?.length) {
      <ul
        id="assist-list"
        role="listbox"
        aria-label="Functions"
        class="assist"
        data-testid="suggestions"
      >
        @for (s of help?.suggestions; track s.name; let i = $index) {
          <li
            role="option"
            [id]="'assist-' + i"
            [attr.aria-selected]="i === session.picked()"
            class="assist-item"
            [class.assist-on]="i === session.picked()"
            (mousedown)="$event.preventDefault(); session.accept(s.name)"
          >
            <span class="font-mono text-xs font-semibold">{{ s.name }}</span>
            <span class="truncate text-xs text-zinc-600 dark:text-zinc-400">{{ s.help }}</span>
          </li>
        }
      </ul>
    } @else if (help?.call; as call) {
      <!-- prettier-ignore -->
      <p class="assist px-2 py-1 font-mono text-xs" data-testid="signature">
        {{ call.name }}(@for (arg of call.args; track $index) {<span [class.arg-on]="$index === call.active">{{ arg }}</span>{{ $last ? '' : ', ' }}})
      </p>
    }
  `,
})
export class AssistBox {
  protected readonly session = inject(EditSession);
}
