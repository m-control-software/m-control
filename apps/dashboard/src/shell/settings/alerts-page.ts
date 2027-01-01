import { Component, computed, inject } from '@angular/core';
import { Hub } from '../../hub/hub';
import { TodoText } from '../../hub/todo';
import { LIMITS, limitsWords, wordsFor } from '../../hub/words';
import { waitBar } from '../../tile/words';
import { type LimitName, nextLimit } from './limits';
import { LimitsChanges } from './limits-changes';
import { Stepper } from './stepper';

/** A wait to look at, in minutes: shorter than the alert limit of the design. */
const SAMPLE_MIN = 8;
const ROWS: LimitName[] = ['alertMin', 'takeoverMin'];

/** The two limits that all screens share, and a wait bar that shows what they do. */
@Component({
  selector: 'mc-alerts-page',
  imports: [Stepper, TodoText],
  providers: [LimitsChanges],
  host: { class: 'page', role: 'region', 'aria-label': 'Alerts' },
  template: `
    <header>
      <h2>Alerts</h2>
      <span>All screens</span>
    </header>
    <div class="cols is-one">
      <div>
        @if (rows(); as rows) {
          <div class="limits" [style.--wait-mark-at]="bar().markAt + '%'">
            <div aria-hidden="true">
              <div class="wait"><i [style.width.%]="bar().part"></i></div>
              <div class="limits-scale">
                <span>0</span><span>Alert</span><span>Takeover</span>
              </div>
            </div>
            @for (row of rows; track row.name) {
              <mc-stepper
                [name]="row.words"
                [value]="row.value"
                [less]="row.less"
                [more]="row.more"
                (step)="changes.step(row.name, $event)"
              />
            }
          </div>
        }
        <div role="status">
          @if (says(); as says) {
            <p class="limits-says">
              {{ says.is }}
              @if (says.todo; as todo) {
                <mc-todo [parts]="todo" />
              }
            </p>
          }
        </div>
        <p>{{ words.yet }}</p>
      </div>
    </div>
  `,
})
export class AlertsPage {
  private readonly state = inject(Hub).state;
  protected readonly changes = inject(LimitsChanges);
  protected readonly words = LIMITS;

  protected readonly rows = computed(() => {
    const limits = this.changes.limits();
    const canChange = this.changes.canChange();
    return (
      limits &&
      ROWS.map((name) => ({
        name,
        words: LIMITS.rows[name],
        value: limits[name],
        less: canChange ? nextLimit(limits, name, -1) : null,
        more: canChange ? nextLimit(limits, name, 1) : null,
      }))
    );
  });
  protected readonly bar = computed(() =>
    waitBar(SAMPLE_MIN, this.changes.limits()!)
  );
  protected readonly says = computed(() => {
    const state = this.state();
    // Whatever else keeps the page from its hub, it says so here as in the place of the board.
    return state.is === 'live' || state.is === 'silent'
      ? limitsWords(state.is === 'silent' ? 'silent' : this.changes.trouble())
      : wordsFor(state);
  });
}
