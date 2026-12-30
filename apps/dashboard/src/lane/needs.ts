import { Component, computed, input } from '@angular/core';
import type { AgentSession } from '@m-control/contracts';
import { laneWords } from './words';

/**
 * The top of the lane: how many sessions need the user, or that none does, and who cannot say. The list
 * of the waits and the alerts come with B-209.
 */
@Component({
  selector: 'mc-lane-needs',
  template: `
    <div class="needs" [class.is-calm]="says().waiting === 0">
      <h2>
        @if (says().waiting) {
          <span class="needs-count">{{ says().waiting }}</span
          >&ngsp;
        }
        <span class="needs-head">{{ says().head }}</span>
      </h2>
      @for (line of says().more; track $index) {
        <p>{{ line }}</p>
      }
    </div>
    @if (isDemo()) {
      <p class="needs-demo">These sessions are made up.</p>
    }
  `,
})
export class LaneNeeds {
  readonly sessions = input.required<readonly AgentSession[]>();
  readonly isDemo = input(false);
  protected readonly says = computed(() => laneWords(this.sessions()));
}
