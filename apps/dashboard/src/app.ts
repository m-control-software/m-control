import { Component, computed, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Hub } from './hub/hub';
import { HubGone } from './hub/hub-gone';
import { Notices, NoticesOpen, NoticesView } from './hub/notices';
import { LaneNeeds } from './lane/needs';
import { LaneNoAgents } from './shell/no-agents';
import { Shell } from './shell/shell';

/** The page: the shell, and what fills its places. */
@Component({
  selector: 'mc-app',
  imports: [
    HubGone,
    LaneNeeds,
    LaneNoAgents,
    Notices,
    NoticesOpen,
    RouterOutlet,
    Shell,
  ],
  template: `
    <mc-shell>
      <mc-hub-gone lane-top />
      @if (hasSessions()) {
        <mc-lane-needs lane-top [sessions]="sessions()" [isDemo]="isDemo()" />
      }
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
  protected readonly isDemo = this.hub.isDemo;
  protected readonly sessions = this.hub.sessions;
  /** Only a hub that answers can say how many need the user, or that there is none. */
  private readonly isLive = computed(() => this.hub.state().is === 'live');
  protected readonly hasSessions = computed(
    () => this.isLive() && this.sessions().length > 0
  );
  protected readonly hasNoAgents = computed(
    () => this.isLive() && this.sessions().length === 0
  );
}
