import { Component, computed, inject } from '@angular/core';
import { Visits } from '../hub/visits';
import { wordsFor } from '../hub/words';
import { NoAgents } from './no-agents';

/** The place of the board. Until B-125 brings the tiles, it says why there are none. */
@Component({
  selector: 'mc-board',
  imports: [NoAgents],
  template: `
    <div class="says" role="status">
      @if (words(); as says) {
        @if (isSignedIn()) {
          <mc-no-agents />
          <p class="says-small">{{ says.is }}</p>
        } @else {
          <p class="says-title">{{ says.is }}</p>
          @if (says.todo; as todo) {
            <p>
              {{ todo[0] }}<code>{{ todo[1] }}</code
              >{{ todo[2] }}
            </p>
          }
        }
      }
    </div>
  `,
})
export class Board {
  private readonly state = inject(Visits).state;
  protected readonly isSignedIn = computed(
    () => this.state()?.is === 'signed-in'
  );
  protected readonly words = computed(() => {
    const state = this.state();
    return state && wordsFor(state);
  });
}
