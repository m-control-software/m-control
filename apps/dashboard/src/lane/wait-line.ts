import { Component, computed, inject, input, output } from '@angular/core';
import type { AgentSession } from '@m-control/contracts';
import { Hub } from '../hub/hub';
import { WindowLayout } from '../shell/window-layout';
import { Fitter, Fit } from '../tile/fit';
import { waitsOf } from './waits';
import { laneWords, lineForms, waitRow } from './words';

/**
 * All that the lane says about the waits, in one line: how many there are, the newest and the oldest. It is at the top
 * of a session that fills the window, and in a lane that is too low for a list.
 */
@Component({
  selector: 'mc-wait-line',
  imports: [Fit],
  providers: [Fitter],
  template: `
    @if (isAlone()) {
      <div class="line-head">
        @if (says().waiting > 0 && !isSilent()) {
          <span class="line-count" aria-hidden="true">{{
            says().waiting
          }}</span>
        }
        <div>
          <h2 [attr.aria-label]="heading()">
            {{ isSilent() ? 'Can’t tell' : says().head }}
          </h2>
          @if (!isSilent() && says().waiting === 0) {
            <p class="line-more">{{ says().more[0] }}</p>
          }
          @if (hasLabel()) {
            <span class="demo-label">DEMO</span>
          }
        </div>
      </div>
    }
    @for (one of shown(); track one.id) {
      <button
        type="button"
        class="line-wait"
        data-surface="need"
        [attr.aria-label]="one.label"
        (click)="opened.emit(one.id)"
      >
        <span class="line-words">
          <span class="line-name" data-user [mcFit]="one.name"></span>
          <span class="line-says" [mcFit]="one.forms"></span>
        </span>
        <span class="line-time">{{ one.time }}</span>
      </button>
    }
  `,
})
export class WaitLine {
  readonly sessions = input.required<readonly AgentSession[]>();
  readonly now = input.required<number>();
  /** The hub does not answer, so nobody knows who waits. */
  readonly isSilent = input(false);
  /** There is no lane beside it, so it says how many wait, and that this is a demo. */
  readonly isAlone = input(false);
  readonly opened = output<string>();
  private readonly isDemo = inject(Hub).isDemo;
  private readonly layout = inject(WindowLayout).current;
  /** In the other layouts it is in the bar, which stays. */
  protected readonly hasLabel = computed(
    () => this.isDemo() && this.layout().id === 'strip'
  );
  protected readonly says = computed(() => laneWords(this.sessions()));
  protected readonly heading = computed(() => {
    const { waiting, head } = this.says();
    return waiting && !this.isSilent() ? `${waiting} ${head}` : null;
  });
  protected readonly shown = computed(() => {
    if (this.isSilent()) return [];
    const all = this.sessions();
    const waits = waitsOf(all);
    const count = waits.length;
    const ends = count > 1 ? [waits[count - 1], waits[0]] : waits;
    return ends.map((one, i) => {
      const row = waitRow(one, all, this.now());
      // In a lane that is low nothing else says how many there are.
      const which =
        count === 1
          ? ''
          : `${['Newest', 'Oldest'][i]}${this.isAlone() ? '' : ` of ${count}`}`;
      return { id: one.id, ...row, forms: lineForms(which, row.says) };
    });
  });
}
