import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { segments, type Match } from '../lib/engine';

/** The test text with every match marked; the selected one gets a ring. */
@Component({
  selector: 'app-highlighted-text',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="max-h-80 min-h-24 overflow-auto rounded-lg bg-slate-50 p-3 font-mono text-sm leading-6 break-words whitespace-pre-wrap dark:bg-slate-950/60"
      data-testid="highlight"
    >
      @for (seg of parts(); track $index) {
        @if (seg.match === null) {
          <span>{{ seg.text }}</span>
        } @else if (seg.empty) {
          <span
            class="zero"
            [class.zero-on]="seg.match === selected()"
            [attr.title]="'Match ' + (seg.match + 1) + ' (empty)'"
            (click)="pick.emit(seg.match)"
          ></span>
        } @else {
          <mark
            class="hit"
            [class.hit-alt]="seg.match % 2 === 1"
            [class.hit-on]="seg.match === selected()"
            [attr.data-match]="seg.match"
            [attr.title]="'Match ' + (seg.match + 1)"
            (click)="pick.emit(seg.match)"
            >{{ seg.text }}</mark
          >
        }
      } @empty {
        <span class="text-slate-400 italic">Nothing to show yet: type or paste some test text.</span>
      }
    </div>
  `,
})
export class HighlightedText {
  readonly text = input.required<string>();
  readonly matches = input.required<readonly Match[]>();
  readonly selected = input<number>(-1);
  readonly pick = output<number>();

  protected readonly parts = computed(() => segments(this.text(), this.matches()));
}
