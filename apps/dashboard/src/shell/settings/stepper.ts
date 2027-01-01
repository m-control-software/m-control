import { Component, input, output } from '@angular/core';
import { minutes } from '../../hub/words';
import { STEP } from './limits';

/** One limit: its name, and its value between a minus and a plus. */
@Component({
  selector: 'mc-stepper',
  host: { role: 'group', '[attr.aria-label]': 'name()' },
  template: `
    <span class="step-name">{{ name() }}</span>
    <div class="step">
      <!-- At its end a button is not "disabled": it would lose the focus, and the next arrow key would
           begin at the top of the page. -->
      <button
        class="btn is-line is-square"
        type="button"
        [attr.aria-label]="by(less()) + ' less'"
        [attr.aria-disabled]="less() === null"
        (click)="step.emit(-1)"
      >
        −
      </button>
      <output>{{ value() }} min</output>
      <button
        class="btn is-line is-square"
        type="button"
        [attr.aria-label]="by(more()) + ' more'"
        [attr.aria-disabled]="more() === null"
        (click)="step.emit(1)"
      >
        +
      </button>
    </div>
  `,
})
export class Stepper {
  readonly name = input.required<string>();
  /** In minutes. */
  readonly value = input.required<number>();
  /** What a press leads to. null: nothing can be pressed there now. */
  readonly less = input.required<number | null>();
  readonly more = input.required<number | null>();
  /** One step less, or one more. */
  readonly step = output<-1 | 1>();

  /** A value between two steps is nearer to the next one. */
  protected by(to: number | null): string {
    return minutes(to === null ? STEP : Math.abs(to - this.value()));
  }
}
