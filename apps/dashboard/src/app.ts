import { Component, computed, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Visits } from './hub/visits';
import { LaneNoAgents } from './shell/no-agents';
import { Shell } from './shell/shell';

/** The page: the shell, and what fills its places. */
@Component({
  selector: 'mc-app',
  imports: [LaneNoAgents, RouterOutlet, Shell],
  template: `
    <mc-shell>
      @if (isSignedIn()) {
        <mc-lane-no-agents lane-calm />
      }
      <router-outlet />
    </mc-shell>
  `,
})
export class App {
  private readonly state = inject(Visits).state;
  /** Before that nobody knows what the hub has. */
  protected readonly isSignedIn = computed(
    () => this.state()?.is === 'signed-in'
  );
}
