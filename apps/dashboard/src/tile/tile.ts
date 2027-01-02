import {
  Component,
  computed,
  effect,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import type { AgentSession } from '@m-control/contracts';
import { STATUSES } from '@m-control/tokens';
import { Icon } from '../shell/icon';
import { Fit } from './fit';
import { tileWords, type WaitLimits } from './words';

/**
 * One session. A tap, a click and Enter open it. The space bar is for moving it (docs/design/README.md, "Moving a
 * tile").
 *
 * Its texts are computed from the session and the time, and only another text changes the page.
 */
@Component({
  selector: 'mc-tile',
  imports: [Fit, Icon],
  host: {
    class: 'tile',
    role: 'button',
    tabindex: '0',
    '[attr.aria-label]': 'says().label',
    '[attr.data-status]': 'says().status',
    '[attr.data-density]': 'isCompact() ? "compact" : "large"',
    '[attr.data-look]': 'look().look',
    '[attr.data-surface]': 'look().surface',
    '[class.is-quiet]': 'isQuiet()',
    '[class.is-joined]': 'isJoined()',
    '[class.is-new]': 'isNew()',
    '[attr.data-session]': 'session().id',
    '(animationend)': 'isNew.set(false)',
    '(click)': 'opened.emit(session().id)',
    '(keydown.enter)': 'opened.emit(session().id)',
  },
  template: `
    @if (!isCompact()) {
      <div class="tile-row tile-from">
        <span class="tile-fit" [mcFit]="says().from"></span>
        <span class="tile-num">{{ says().read }}</span>
      </div>
    }
    <div class="tile-row tile-top">
      <div
        class="tile-fit tile-name"
        [attr.data-user]="isNamed() ? '' : null"
        [mcFit]="says().project"
        [mcFitWith]="isQuiet()"
      ></div>
      @if (isCompact()) {
        <span class="tile-num tile-time">{{ says().time }}</span>
      }
    </div>
    @if (isCompact() && says().was) {
      <div class="tile-title">{{ says().was }}</div>
    } @else {
      <div class="tile-title" data-user>{{ says().title || blank }}</div>
    }
    @if (!isCompact()) {
      <div class="tile-fit tile-branch" data-user [mcFit]="says().branch"></div>
    }
    <div class="tile-status">
      <svg
        [mcIcon]="look().icon"
        [class.is-turning]="look().motion === 'spin'"
        [style.color]="iconInk()"
      ></svg>
      <span
        class="tile-fit"
        [mcFit]="says().words"
        [mcFitWith]="isQuiet()"
      ></span>
    </div>
    @if (!isCompact()) {
      <div class="tile-row tile-last">
        <span class="tile-fit" [mcFit]="says().last"></span>
        <span class="tile-num tile-time">{{ says().time || blank }}</span>
      </div>
    }
    @if (says().waited !== null) {
      <div class="wait" [style.--wait-mark-at]="says().markAt + '%'">
        <i [style.width.%]="says().waited"></i>
      </div>
    }
  `,
})
export class Tile {
  readonly session = input.required<AgentSession>();
  readonly now = input.required<number>();
  /** When the hub was heard, if it does not answer now. null: it does. */
  readonly silentSince = input<number | null>(null);
  readonly limits = input.required<WaitLimits>();
  readonly isCompact = input(false);
  /** Next to a tile of the same project. */
  readonly isJoined = input(false);
  readonly opened = output<string>();

  protected readonly says = computed(
    () =>
      tileWords(this.session(), {
        now: this.now(),
        silentSince: this.silentSince(),
        limits: this.limits(),
      }),
    { equal: (a, b) => JSON.stringify(a) === JSON.stringify(b) }
  );
  protected readonly look = computed(() => STATUSES[this.says().status]);
  protected readonly isQuiet = computed(() => this.look().ink !== 'ink');
  protected readonly isNamed = computed(
    () => typeof this.says().project === 'string'
  );
  protected readonly iconInk = computed(() => {
    const { iconInk } = this.look();
    return iconInk ? `var(--c-${iconInk})` : null;
  });
  /** A line without a text is as high as one with it. */
  protected readonly blank = '\u200b';

  /** It has begun to wait while it was on the page: a tile that was just drawn pulses for nobody. */
  protected readonly isNew = signal(false);

  constructor() {
    let didWait: boolean | null = null;
    // The status of the session, and not what the tile shows: a hub that is back brings no news.
    const waits = computed(() => STATUSES[this.session().status].needsYou);
    effect(() => {
      const isWaiting = waits();
      untracked(() => this.isNew.set(isWaiting && didWait === false));
      didWait = isWaiting;
    });
  }
}
