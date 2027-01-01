import { Component, computed, inject, input, output } from '@angular/core';
import type { AgentSession } from '@m-control/contracts';
import { Hub } from '../hub/hub';
import { WindowLayout } from '../shell/window-layout';
import { Fitter, Fit } from '../tile/fit';
import { waitsOf } from './waits';
import { laneWords, waitRow } from './words';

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
      <h2 class="line-head" [attr.aria-label]="heading()">
        @if (says().waiting > 0 && !isSilent()) {
          <span class="line-count" aria-hidden="true">{{
            says().waiting
          }}</span>
        }
        {{ isSilent() ? 'Can’t tell' : says().head }}
      </h2>
    }
    @for (one of shown(); track one.id) {
      <button
        type="button"
        class="line-wait"
        data-surface="need"
        [attr.aria-label]="one.label"
        (click)="opened.emit(one.id)"
      >
        @if (one.which) {
          <span class="line-which">{{ one.which }}</span>
        }
        <span class="line-name" data-user [mcFit]="one.name"></span>
        @if (isAlone()) {
          <span class="line-says" [mcFit]="one.says"></span>
        }
        <span class="line-time">{{ one.time }}</span>
      </button>
    }
    @if (!isSilent() && says().waiting === 0) {
      <p class="line-more">{{ says().more[0] }}</p>
    }
    @if (isAlone()) {
      <span class="line-end">
        @if (hasLabel()) {
          <span class="demo-label">DEMO</span>
        }
        <button type="button" class="btn is-line" (click)="back.emit()">
          Back to the board
        </button>
      </span>
    }
  `,
})
export class WaitLine {
  readonly sessions = input.required<readonly AgentSession[]>();
  readonly now = input.required<number>();
  /** The hub does not answer, so nobody knows who waits. */
  readonly isSilent = input(false);
  /** There is no lane beside it: it has a heading, the label of a demo and the way back then. */
  readonly isAlone = input(false);
  readonly opened = output<string>();
  readonly back = output();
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
    const [oldest] = waits;
    const newest = waits.at(-1);
    return [newest, oldest].flatMap((one, i) =>
      !one || (i === 1 && one === newest)
        ? []
        : [
            {
              id: one.id,
              which: this.which(i, waits.length),
              ...waitRow(one, all, this.now()),
            },
          ]
    );
  });

  /** In a lane that is low nothing else says how many there are. */
  private which(i: number, count: number): string {
    if (count === 1) return this.isAlone() ? '' : 'Needs you';
    const which = ['Newest', 'Oldest'][i];
    return this.isAlone() ? which : `${which} of ${count}`;
  }
}
