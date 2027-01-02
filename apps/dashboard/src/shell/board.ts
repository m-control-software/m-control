import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
} from '@angular/core';
import { BoardSays } from '../hub/board-says';
import { WAIT_LIMITS } from '@m-control/tokens';
import { Hub } from '../hub/hub';
import { TodoText } from '../hub/todo';
import { wordsFor } from '../hub/words';
import { Now } from '../now';
import { OpenSession } from '../session/open-session';
import { Tiles } from '../tile/tiles';

/**
 * The place of the board: a tile for each session, or why there is none. While the hub does not answer,
 * the tiles stay and say that nothing is read now. In every other state they would be of a hub that this
 * page has nothing to do with.
 */
@Component({
  selector: 'mc-board',
  imports: [BoardSays, Tiles, TodoText],
  host: { tabindex: '-1' },
  template: `
    @if (hasTiles()) {
      <mc-tiles
        [sessions]="sessions()"
        [now]="now()"
        [silentSince]="silentSince()"
        [limits]="limits()"
        (opened)="view.open($event)"
      />
    }
    <div class="says" role="status">
      @if (!hasTiles() && words(); as says) {
        @if (isSignedIn()) {
          <mc-board-says />
          <p class="says-small">{{ says.is }}</p>
        } @else {
          <p class="says-title">{{ says.is }}</p>
          @if (says.todo; as todo) {
            <p><mc-todo [parts]="todo" /></p>
          }
        }
      }
    </div>
  `,
})
export class Board {
  private readonly hub = inject(Hub);
  protected readonly view = inject(OpenSession);
  private readonly state = this.hub.state;
  protected readonly now = inject(Now).now;
  protected readonly sessions = this.hub.sessions;
  protected readonly limits = computed(
    () => this.hub.settings() ?? WAIT_LIMITS
  );
  protected readonly isSignedIn = computed(() => this.state().is === 'live');
  protected readonly hasTiles = computed(
    () =>
      (this.state().is === 'live' || this.state().is === 'silent') &&
      this.sessions().length > 0
  );
  protected readonly words = computed(() => wordsFor(this.state()));
  protected readonly silentSince = computed(() =>
    this.state().is === 'silent' ? (this.hub.heard() ?? this.now()) : null
  );

  constructor() {
    const here = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const injector = inject(Injector);
    // This runs before the tiles go. One that has the focus would leave it to nobody, and the next key
    // would begin at the top of the page.
    effect(() => {
      if (this.hasTiles() || !here.contains(here.ownerDocument.activeElement))
        return;
      afterNextRender(() => here.focus({ preventScroll: true }), { injector });
    });
  }
}
