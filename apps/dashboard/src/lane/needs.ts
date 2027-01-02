import { Component, computed, input } from '@angular/core';
import type { AgentSession } from '@m-control/contracts';
import { laneWords } from './words';

/**
 * The top of the lane: how many sessions need the user, or that none does, and who cannot say. Who
 * they are is in wait-list.ts. The alerts come with B-209.
 */
@Component({
  selector: 'mc-lane-needs',
  template: `
    <div class="needs" [class.is-calm]="says().waiting === 0">
      @if (says().waiting; as waiting) {
        <span class="needs-count" aria-hidden="true">{{ waiting }}</span>
      }
      <div class="needs-words">
        <h2 [attr.aria-label]="heading()">{{ says().head }}</h2>
        @for (line of says().more; track $index) {
          <p>{{ line }}</p>
        }
      </div>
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
  /** With the number, which stands beside it. */
  protected readonly heading = computed(() => {
    const { waiting, head } = this.says();
    return waiting ? `${waiting} ${head}` : null;
  });
}
