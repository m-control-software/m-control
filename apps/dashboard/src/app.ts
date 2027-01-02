import { Component, computed, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Hub } from './hub/hub';
import { HubGone } from './hub/hub-gone';
import { Notices, NoticesOpen, NoticesView } from './hub/notices';
import { LaneNeeds } from './lane/needs';
import { WaitList } from './lane/wait-list';
import { Now } from './now';
import { OpenSession } from './session/open-session';
import { SessionOpen } from './session/session-view';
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
    SessionOpen,
    Shell,
    WaitList,
  ],
  template: `
    <mc-shell>
      <mc-hub-gone lane-top />
      @if (hasSessions() && !waits.isLow()) {
        <mc-lane-needs lane-top [sessions]="sessions()" [isDemo]="isDemo()" />
      }
      <mc-wait-list
        #waits
        lane-list
        [sessions]="hasSessions() ? sessions() : []"
        [now]="now()"
        [openId]="view.current()?.id ?? null"
        (opened)="view.open($event)"
      />
      <mc-notices lane-list />
      @if (hasNoAgents()) {
        <mc-lane-no-agents lane-calm />
      }
      <!-- Nobody gets to what is below an opened view. -->
      <div
        class="under"
        [class.is-hidden]="view.current() !== null"
        [attr.inert]="isCovered() ? '' : null"
      >
        <router-outlet />
      </div>
      <mc-session-open over-board [attr.inert]="hasNotice() ? '' : null" />
      <mc-notices-open over-board />
    </mc-shell>
  `,
})
export class App {
  private readonly hub = inject(Hub);
  protected readonly view = inject(OpenSession);
  protected readonly now = inject(Now).now;
  protected readonly hasNotice = inject(NoticesView).isOpen;
  protected readonly isCovered = computed(
    () => this.hasNotice() || this.view.current() !== null
  );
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
