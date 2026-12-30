import { Component, computed, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Hub } from './hub/hub';
import { HubGone } from './hub/hub-gone';
import { Notices, NoticesOpen, NoticesView } from './hub/notices';
import { LaneNoAgents } from './shell/no-agents';
import { Shell } from './shell/shell';

/** The page: the shell, and what fills its places. */
@Component({
  selector: 'mc-app',
  imports: [HubGone, LaneNoAgents, Notices, NoticesOpen, RouterOutlet, Shell],
  template: `
    <mc-shell>
      <mc-hub-gone lane-top />
      <mc-notices lane-list />
      @if (hasNoAgents()) {
        <mc-lane-no-agents lane-calm />
      }
      <!-- Nobody gets to what is below an opened view. -->
      <div class="under" [attr.inert]="isCovered() ? '' : null">
        <router-outlet />
      </div>
      <mc-notices-open over-board />
    </mc-shell>
  `,
})
export class App {
  private readonly hub = inject(Hub);
  protected readonly isCovered = inject(NoticesView).isOpen;
  /** Only a hub that answers can say so, and only one that has no session. */
  protected readonly hasNoAgents = computed(
    () => this.hub.state().is === 'live' && this.hub.sessions().length === 0
  );
}
