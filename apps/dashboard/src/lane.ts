import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import {
  type Session,
  age,
  byWait,
  count,
  readClearly,
  word,
} from '@m-control/contracts';
import { Icon, Logo } from './art';
import { Middle, WaitBar } from './session-tile';

@Component({
  selector: 'aside[mcLane]',
  imports: [Icon, Logo, Middle, WaitBar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'lane' },
  template: `
    @if (waiting().length; as n) {
      <div class="lanehead">
        <span class="count num">{{ n }}</span>
        <b>
          {{ n === 1 ? 'needs' : 'need' }} you<small>{{ clearly() }}</small>
        </b>
      </div>
    } @else {
      <div class="calm">Nothing needs you</div>
    }
    @for (s of waiting().slice(0, 3); track s.id) {
      <div
        class="litem"
        data-open
        tabindex="0"
        role="button"
        (click)="opened.emit(s)"
        (keydown.enter)="opened.emit(s)"
      >
        <div class="r">
          <span class="age num">{{ age(s.minutes) }}</span>
          <div class="min0">
            <div class="n clip"><span [mcMiddle]="s.repo"></span></div>
            <div class="w clip">{{ word(s) }} · {{ s.at }}</div>
          </div>
        </div>
        <div class="wait" [mcMinutes]="s.minutes"></div>
      </div>
    }
    @for (k of also(); track k.status) {
      <div class="also">
        <svg [mcIcon]="k.status"></svg><span>{{ k.text }}</span>
      </div>
    }
    <div class="lanefoot">
      <svg mcLogo></svg>
      <span class="ver">v0.3.0</span>
      <span class="clock num">14:32</span>
      <button class="btn line icbtn" aria-label="Settings">
        <svg mcIcon="settings"></svg>
      </button>
    </div>
  `,
})
export class Lane {
  readonly sessions = input.required<readonly Session[]>();
  readonly opened = output<Session>();

  protected readonly waiting = computed(() => byWait(this.sessions()));
  protected readonly clearly = computed(() => readClearly(this.sessions()));
  protected readonly also = computed(() =>
    this.waiting().length >= 3
      ? []
      : (['failed', 'done'] as const)
          .map((status) => ({ status, n: count(this.sessions(), status) }))
          .filter(({ n }) => n > 0)
          .map(({ status, n }) => ({
            status,
            text: `${n} ${status === 'done' ? 'done, not read' : status}`,
          }))
  );
  protected readonly age = age;
  protected readonly word = word;
}
