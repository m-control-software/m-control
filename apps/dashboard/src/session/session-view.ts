import {
  Component,
  DestroyRef,
  DOCUMENT,
  ElementRef,
  Injector,
  afterNextRender,
  afterRenderEffect,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import type { AgentSession } from '@m-control/contracts';
import { STATUSES, WAIT_LIMITS } from '@m-control/tokens';
import type { Act, Acted } from '../hub/act-on-session';
import { Hub } from '../hub/hub';
import { NoticesView } from '../hub/notices';
import { dayOf } from '../hub/words';
import { WaitLine } from '../lane/wait-line';
import { Now } from '../now';
import { canScroll } from '../shell/arrows';
import { Icon } from '../shell/icon';
import { WindowLayout } from '../shell/window-layout';
import { tileWords } from '../tile/words';
import { timeOfDay } from '../time';
import { Message } from './message';
import { type OpenConversation, OpenSession } from './open-session';
import { Question } from './question';
import { type Item, storyOf } from './steps';
import {
  ACTING,
  MORE,
  WHY,
  actWords,
  actShortWords,
  actedWords,
  cutWords,
  fromWords,
  openWords,
  placeWords,
  silentWords,
  waitWords,
} from './words';

/** One line of the view, with its time and, where a new one begins, its day. */
type Row = Item & { time: string; day: string };

/** So many letters of a project, a title and a branch together are more than some lines beside the rest. */
const LONG_NAMES = 90;
/** The names of this many files are there, and the others are counted. */
const FILES = 6;
/** For so long after a key, a touch or a step of a scroll, the next step can come. A slow frame takes some 100 ms. */
const STEP_MS = 300;
/** The end is on the screen when no more than this is below it. A scrolled part is never at an exact pixel. */
const HAIR_PX = 2;
/** So long the names of the session make room for what came of a tap, where there is no other place for it. */
const TOLD_MS = 15_000;

/**
 * An open session: what it did since the last prompt, what it says, and what it waits for. Or all of its
 * conversation. It only shows: whoever answers does it where the session runs.
 */
@Component({
  selector: 'mc-session',
  imports: [Icon, Message, NgTemplateOutlet, Question, WaitLine],
  host: {
    '(document:keydown.escape)': 'leave($event)',
  },
  template: `
    <section
      class="session"
      [class.is-alone]="view.isWhole()"
      [class.is-short]="isShort()"
      [class.is-told]="headSays() !== ''"
      [attr.aria-label]="label()"
    >
      <div class="session-top" [class.has-long-names]="hasLongNames()">
        @if (view.isWhole()) {
          <mc-wait-line
            [sessions]="sessions()"
            [now]="now()"
            [isSilent]="silentSince() !== null"
            [isAlone]="true"
            (opened)="view.open($event)"
          />
          <i class="session-break"></i>
        }
        <header class="session-head">
          @if (session(); as one) {
            <div class="session-names">
              <h2 [attr.data-user]="one.project ? '' : null">
                {{ one.project ?? 'Project unknown' }}
              </h2>
              @if (one.title) {
                <p class="session-title" data-user>{{ one.title }}</p>
              }
              <p class="session-from">
                @if (one.branch) {
                  <span data-user>{{ one.branch }}</span>
                }
                <span>{{ from() }}</span>
              </p>
            </div>
            <div class="session-status" [attr.data-status]="says()!.status">
              <svg
                [mcIcon]="look().icon"
                [class.is-turning]="look().motion === 'spin'"
              ></svg>
              <p>
                <strong>{{ says()!.words[0] }}</strong>
                <span>{{ statusMore() }}</span>
              </p>
            </div>
          }
          @if (isShort()) {
            <p class="session-told" role="status">{{ headSays() }}</p>
          }
          @if (session() && view.isWhole()) {
            <div class="session-acts">
              <ng-container *ngTemplateOutlet="acts" />
            </div>
          }
          <div class="session-controls">
            @if (session()) {
              <div
                class="session-switch"
                role="radiogroup"
                aria-label="What is shown"
              >
                @for (side of sides; track side.name) {
                  <button
                    type="button"
                    class="pick"
                    role="radio"
                    [attr.aria-checked]="isWholeStory() === side.isAll"
                    (click)="isWholeStory.set(side.isAll)"
                  >
                    {{ side.name }}
                  </button>
                }
              </div>
              <button
                type="button"
                class="btn is-line"
                [attr.aria-label]="isShort() ? 'Show the lane' : null"
                (click)="view.fillWindow(!view.isWhole())"
              >
                {{
                  isShort()
                    ? 'Lane'
                    : view.isWhole()
                      ? 'Show the lane'
                      : 'Whole window'
                }}
              </button>
            }
            <button type="button" class="btn is-line" (click)="view.close()">
              Close
            </button>
          </div>
        </header>
      </div>
      <div class="session-says" role="status">
        @if (silentSince() !== null) {
          <p>{{ silentSays() }}</p>
        }
        @if (hasText() && why(); as reason) {
          <p>{{ whyWords[reason] }}</p>
        }
        @if (view.isWhole() && !isShort() && session() && actSays()) {
          <p class="session-acted">{{ actSays() }}</p>
        }
      </div>
      <div
        #scroll
        class="session-scroll"
        tabindex="0"
        role="region"
        aria-label="Conversation"
        (keydown)="keepKey($event)"
        (wheel)="moves()"
        (pointerdown)="moves()"
        (scroll)="scrolled()"
      >
        <div class="session-main">
          @if (!hasText()) {
            <p class="session-why" role="status">{{ saysEmpty() }}</p>
          } @else if (isWholeStory()) {
            <p class="session-note">{{ more.left }}</p>
          }
          @if (earlier(); as earlier) {
            <div class="session-earlier">
              @if (earlier.says) {
                <span>{{ earlier.says }}</span>
              }
              @if (conversation().hasOlder()) {
                <button
                  type="button"
                  class="btn is-line"
                  [attr.aria-disabled]="
                    conversation().isAskingOlder() ? true : null
                  "
                  (click)="conversation().askOlder()"
                >
                  Show earlier
                </button>
              }
            </div>
          }
          @for (row of rows(); track row.id) {
            @if (row.day) {
              <p class="session-day">{{ row.day }}</p>
            }
            @if (filesBefore() === row.id) {
              <ng-container *ngTemplateOutlet="turnFiles" />
            }
            <div
              class="session-row"
              [class.is-user]="row.is === 'said' && row.said.by === 'user'"
              [class.is-said]="row.is === 'said'"
              [attr.data-entry]="row.id"
            >
              <time>{{ row.time }}</time>
              @if (row.is === 'step') {
                <p class="session-step" data-user>{{ row.says }}</p>
              } @else {
                <div class="session-said">
                  @if (row.said.failed) {
                    <p class="session-failed">{{ more.failed }}</p>
                  }
                  <mc-message [text]="row.said.text" [cut]="row.said.cut" />
                </div>
              }
            </div>
          }
          @if (filesBefore() === '') {
            <ng-container *ngTemplateOutlet="turnFiles" />
          }
          @if (hasText() && isAnswerMissing()) {
            <div class="session-row">
              <time></time>
              <p class="session-none">{{ more.noAnswer }}</p>
            </div>
          }
          @if (tail(); as tail) {
            <div
              #tail
              class="session-row session-tail"
              [attr.data-surface]="tail.waits ? 'need' : null"
            >
              <time>{{ waitsSince() }}</time>
              <div>
                @if (tail.waits && wait(); as wait) {
                  <p class="session-wait">
                    <strong>{{ wait.is }}</strong>
                    @if (tail.asks.length === 0) {
                      <span>{{ wait.where }}</span>
                    } @else if (view.isWhole()) {
                      <span>{{ place()!.is }}.</span>
                    }
                  </p>
                }
                @for (ask of tail.asks; track ask.id) {
                  <mc-question [call]="ask" />
                }
              </div>
            </div>
            @if (tail.open.length > 0) {
              <div class="session-row session-open">
                <time></time>
                <div>
                  <p class="session-open-head">{{ more.open }}</p>
                  @for (call of tail.open; track call.id) {
                    <div class="session-call" data-user>
                      <p>{{ openWords(call) }}</p>
                      @if (call.does === 'plan' && call.whole) {
                        <mc-message [text]="call.whole" [cut]="call.cut" />
                      } @else if (call.whole) {
                        <pre>{{ call.whole }}</pre>
                        @if (call.cut > 0) {
                          <p>{{ cutWords(call.cut) }}</p>
                        }
                      } @else if (call.questions.length > 0) {
                        <mc-question [call]="call" />
                      }
                    </div>
                  }
                </div>
              </div>
            }
          }
        </div>
        @if (session() && !view.isWhole()) {
          <aside class="session-side">
            <div>
              <h3>{{ place()!.is }}</h3>
              <!-- In one place, so that no sentence moves the buttons away from the finger. -->
              <p class="session-acted" role="status">
                {{ actSays() || place()!.more }}
              </p>
              <div class="session-acts">
                <ng-container *ngTemplateOutlet="acts" />
              </div>
              @if (files().length > 0) {
                <h3>Files of this turn</h3>
                <ul>
                  @for (file of files().slice(0, most); track file) {
                    <li data-user>{{ file }}</li>
                  }
                  @if (files().length > most) {
                    <li class="session-rest">
                      and {{ files().length - most }} more
                    </li>
                  }
                </ul>
              }
            </div>
          </aside>
        }
      </div>
      <ng-template #acts>
        @for (act of actsOf; track act) {
          <button
            type="button"
            class="btn"
            [class.is-line]="act === 'folder'"
            [attr.aria-disabled]="canAct() ? null : true"
            [attr.aria-label]="isShort() ? actNames()[act] : null"
            (click)="doIt(act)"
          >
            {{ isShort() ? actShort()[act] : actNames()[act] }}
          </button>
        }
      </ng-template>
      <ng-template #turnFiles>
        <div class="session-row">
          <time></time>
          <p class="session-files">
            Files of this turn:
            <span data-user>{{ files().slice(0, most).join(', ') }}</span>
            @if (files().length > most) {
              and {{ files().length - most }} more
            }
          </p>
        </div>
      </ng-template>
      @if (hasNew()) {
        <div class="session-new" role="status">
          <span>New below</span>
          <button type="button" class="btn" (click)="toEnd()">
            To the end
          </button>
        </div>
      }
    </section>
  `,
})
export class SessionView {
  readonly id = input.required<string>();
  readonly conversation = input.required<OpenConversation>();

  protected readonly view = inject(OpenSession);
  private readonly hub = inject(Hub);
  private readonly notices = inject(NoticesView);
  private readonly injector = inject(Injector);
  protected readonly now = inject(Now).now;
  protected readonly sessions = this.hub.sessions;
  private readonly scrollOf =
    viewChild.required<ElementRef<HTMLElement>>('scroll');
  private readonly tailOf = viewChild<ElementRef<HTMLElement>>('tail');

  protected readonly sides = [
    { name: 'Steps', isAll: false },
    { name: 'Conversation', isAll: true },
  ];
  protected readonly more = MORE;
  protected readonly whyWords = WHY;
  protected readonly openWords = openWords;
  protected readonly cutWords = cutWords;
  protected readonly most = FILES;
  protected readonly isWholeStory = signal(false);

  // ----- The head -----

  /** As the board has it. null: it was taken off, and nothing of it stays. */
  protected readonly session = computed<AgentSession | null>(() =>
    this.why() === 'gone'
      ? null
      : (this.sessions().find(({ id }) => id === this.id()) ?? null)
  );
  protected readonly label = computed(
    () => this.session()?.project ?? 'A session'
  );
  protected readonly silentSince = computed(() =>
    this.hub.state().is === 'silent' ? (this.hub.heard() ?? this.now()) : null
  );
  protected readonly silentSays = computed(() =>
    silentWords(this.hub.heard(), this.now())
  );
  /** As its tile says it, so that the two never say another thing. */
  protected readonly says = computed(() => {
    const session = this.session();
    return (
      session &&
      tileWords(session, {
        now: this.now(),
        silentSince: this.silentSince(),
        limits: WAIT_LIMITS,
      })
    );
  });
  /** Alone, so that what is made of it does not change with every second. */
  private readonly status = computed(() => this.says()?.status ?? 'unknown');
  protected readonly look = computed(() => STATUSES[this.status()]);
  protected readonly statusMore = computed(() => {
    const { status, last, time } = this.says()!;
    return [time, status === 'stale' ? last[0] : '']
      .filter(Boolean)
      .join(' · ');
  });
  protected readonly from = computed(() => fromWords(this.session()!));
  /** With names of a usual length, all of it has room in one row of a window without the lane. */
  protected readonly hasLongNames = computed(() => {
    const { project, title, branch } = this.session() ?? {};
    return [project, title, branch].join('').length > LONG_NAMES;
  });
  protected readonly place = computed(
    () =>
      this.session() &&
      placeWords(this.says()!.status, { surface: this.session()!.surface })
  );

  // ----- Where it runs, and its folder -----

  protected readonly actsOf: readonly Act[] = ['window', 'folder'];
  protected readonly actNames = computed(() => actWords(this.session()!));
  /** What the hub was asked for, and has not answered yet. */
  private readonly acting = signal<Act | null>(null);
  /** What came of the last tap. It stays until the next one. */
  private readonly acted = signal<(Acted & { at: number }) | null>(null);
  private readonly layout = inject(WindowLayout).current;
  /** The whole window on the strip is for reading, so its head has one row: short names, and no line of its own for a sentence. */
  protected readonly isShort = computed(
    () => this.view.isWhole() && this.layout().id === 'strip'
  );
  protected readonly actShort = computed(() => actShortWords(this.session()!));
  protected readonly canAct = computed(
    () =>
      this.acting() === null &&
      this.silentSince() === null &&
      this.session()?.status !== 'ended'
  );
  protected readonly actSays = computed(() => {
    const acting = this.acting();
    if (acting !== null) return ACTING[acting];
    const acted = this.acted();
    return acted ? actedWords(acted, this.session()?.project ?? null) : '';
  });
  /** The same in the one row, in the place of the names and the status, and not for long. */
  protected readonly headSays = computed(() => {
    const at = this.acted()?.at ?? -Infinity;
    const isNew = this.acting() !== null || this.now() - at < TOLD_MS;
    return this.isShort() && this.session() && isNew ? this.actSays() : '';
  });

  protected async doIt(act: Act): Promise<void> {
    if (!this.canAct()) return;
    this.acting.set(act);
    const acted = await (act === 'window'
      ? this.hub.showSession(this.id())
      : this.hub.openFolder(this.id()));
    this.acted.set({ ...acted, at: this.now() });
    this.acting.set(null);
  }

  // ----- The text -----

  protected readonly why = computed(() => this.conversation().why());
  protected readonly hasText = computed(
    () => this.conversation().entries().length > 0
  );
  protected readonly saysEmpty = computed(() => {
    const why = this.why();
    if (this.silentSince() !== null && why !== 'gone') return WHY.silent;
    if (why !== null) return WHY[why];
    // An answer without an entry: a log in which nobody has said anything yet, or only its newest part.
    const { hasOlder, isAskingOlder } = this.conversation();
    if (!hasOlder()) return WHY['not-yet'];
    return isAskingOlder() ? WHY.reading : MORE.nothing;
  });
  private readonly story = computed(() =>
    storyOf(this.conversation().entries(), this.status())
  );
  protected readonly rows = computed<Row[]>(() => {
    const { steps, answer, all } = this.story();
    const items: readonly Item[] = this.isWholeStory()
      ? all
      : [
          ...steps,
          ...answer.map((said) => ({
            is: 'said' as const,
            id: said.id,
            at: said.at,
            said,
          })),
        ];
    const today = new Date(this.today());
    let before = today.toDateString();
    return items.map((item) => {
      if (item.at === null) return { ...item, time: '', day: '' };
      const at = new Date(item.at);
      const isNewDay = at.toDateString() !== before;
      before = at.toDateString();
      return {
        ...item,
        time: timeOfDay(at),
        day: isNewDay ? dayOf(at, today) : '',
      };
    });
  });
  /** So that the rows are not made anew every second. */
  private readonly today = computed(() =>
    new Date(this.now()).setHours(0, 0, 0, 0)
  );
  protected readonly tail = computed(() => this.story().tail);
  protected readonly files = computed(() => this.story().files);
  /** Without the right column they end the steps: the row that they stand before. Empty: no row follows. */
  protected readonly filesBefore = computed(() => {
    if (!this.view.isWhole() || this.isWholeStory()) return null;
    if (this.files().length === 0) return null;
    return this.story().answer.at(0)?.id ?? '';
  });
  protected readonly isAnswerMissing = computed(
    () =>
      !this.isWholeStory() &&
      this.story().answer.length === 0 &&
      this.status() === 'working'
  );
  protected readonly earlier = computed(() => {
    const hasOlder = this.conversation().hasOlder();
    if (!this.hasText()) return hasOlder ? { says: '' } : null;
    if (this.isWholeStory()) return { says: hasOlder ? '' : MORE.begins };
    return this.story().isStartMissing && hasOlder
      ? { says: MORE.earlier }
      : null;
  });
  protected readonly wait = computed(
    () => this.session() && waitWords(this.session()!)
  );
  protected readonly waitsSince = computed(() => {
    const since = this.session()?.statusSince;
    return since && this.tail()?.waits ? timeOfDay(new Date(since)) : '';
  });

  // ----- Where it is scrolled to -----

  /** The end was on the screen when somebody looked last. Then it stays there. */
  private readonly isAtEnd = signal(true);
  /** What stood at the end when the reader left it. */
  private seen = '';
  /** The reader has scrolled, or is about to. Until then the view stands where it opens, in every window. */
  protected hasMoved = false;
  /**
   * When the reader did something that scrolls, or the text moved by it. Whoever writes `scrollTop` stops a scroll
   * that is under way, and the text would stand still in the middle of it.
   */
  private movedAt = -Infinity;
  /** Where this view has put the text itself. That is no movement of the reader. */
  private putAt = -1;
  private whenStill: ReturnType<typeof setTimeout> | undefined;
  /** What is at the top of the screen, and how far below it. */
  private atTop: { part: Element; by: number } | null = null;
  private readonly last = computed(
    () =>
      `${this.conversation().entries().at(-1)?.id} ${this.tail()?.waits} ${this.tail()?.asks.length}`
  );
  protected readonly hasNew = signal(false);

  constructor() {
    // The keys scroll it at once. A finger has no focus to see.
    afterNextRender(() =>
      this.scrollOf().nativeElement.focus({ preventScroll: true })
    );
    this.keepPlace();
    inject(DestroyRef).onDestroy(() => clearTimeout(this.whenStill));
  }

  /** Before the rows are drawn anew, it takes down where they are, and puts the reader back there. */
  private keepPlace(): void {
    let shown = '';
    effect(() => {
      this.rows();
      this.tail();
      this.earlier();
      const last = this.last();
      // The other side, or the first answer.
      const what = `${this.isWholeStory()} ${this.hasText()}`;
      const isOther = what !== shown;
      shown = what;
      untracked(() => {
        const places = isOther ? [] : this.placesNow();
        afterNextRender(
          () => {
            if (isOther) {
              this.hasMoved = false;
              this.toLastWord();
              this.seen = last;
              this.hasNew.set(false);
            } else if (this.isAtEnd()) return this.follow();
            else {
              this.goBackTo(places);
              this.hasNew.set(last !== this.seen);
            }
            this.scrolled();
          },
          { injector: this.injector }
        );
      });
    });
    // Another font or window gives the text another height, and the reader stays where he was in it.
    afterRenderEffect((onCleanup) => {
      const scroll = this.scrollOf().nativeElement;
      let { clientWidth: width, clientHeight: height } = scroll;
      const watch = new ResizeObserver(() => {
        const { clientWidth, clientHeight } = scroll;
        const isOtherWidth = clientWidth !== width;
        const isOther = isOtherWidth || clientHeight !== height;
        [width, height] = [clientWidth, clientHeight];
        if (isOther && !this.hasMoved) this.toLastWord();
        else if (untracked(this.isAtEnd)) this.follow();
        // Another height moves nothing at the top. "New below" gives one, often while the reader scrolls.
        else if (isOtherWidth) this.backToTop();
      });
      watch.observe(scroll);
      watch.observe(scroll.firstElementChild!);
      onCleanup(() => watch.disconnect());
    });
  }

  /** What is on the screen now, each with its height. */
  private placesNow() {
    const scroll = this.scrollOf().nativeElement;
    const { top, bottom } = scroll.getBoundingClientRect();
    return [...scroll.querySelectorAll<HTMLElement>('[data-entry]')].flatMap(
      (row) => {
        const box = row.getBoundingClientRect();
        return box.bottom > top && box.top < bottom
          ? [{ row, id: row.dataset['entry']!, top: box.top }]
          : [];
      }
    );
  }

  /** A row can be gone, because its step has become one with the one before. The next one is there. */
  private goBackTo(places: ReturnType<SessionView['placesNow']>): void {
    const scroll = this.scrollOf().nativeElement;
    const place = places.find(({ row }) => row.isConnected);
    const moved = place ? place.row.getBoundingClientRect().top - place.top : 0;
    // Not without a reason: it stops a scroll that is under way.
    if (moved !== 0) this.put(scroll.scrollTop + moved);
  }

  /** What was at the top is there again, after the lines have got another length. */
  private backToTop(): void {
    const { atTop } = this;
    const scroll = this.scrollOf().nativeElement;
    if (!atTop?.part.isConnected) return;
    const moved =
      atTop.part.getBoundingClientRect().top -
      scroll.getBoundingClientRect().top -
      atTop.by;
    if (moved !== 0) this.put(scroll.scrollTop + moved);
  }

  /** What is lit, or else the last answer from its first line. With all of it on the screen, this is the end. */
  private toLastWord(): void {
    const scroll = this.scrollOf().nativeElement;
    this.put(scroll.scrollHeight);
    const tail = this.tailOf()?.nativeElement;
    const first =
      tail ??
      (this.isWholeStory()
        ? null
        : scroll.querySelector<HTMLElement>('.session-row.is-said'));
    if (!first) return;
    const { top, height } = scroll.getBoundingClientRect();
    const box = first.getBoundingClientRect();
    // With what stands before it. What waits has its own end on the screen too, as long as it fits.
    const air = parseFloat(getComputedStyle(first).paddingTop) || 0;
    const most = tail ? height - box.height : height;
    const above = Math.max(air, Math.min(height / 4, most));
    const over = top + above - box.top;
    if (over > 0) this.put(scroll.scrollTop - over);
  }

  /** The end stays on the screen, unless the reader is about to leave it: then that is known in a moment. */
  private follow(): void {
    clearTimeout(this.whenStill);
    const still = this.movedAt + STEP_MS - performance.now();
    if (still <= 0) return this.toEnd();
    this.whenStill = setTimeout(() => {
      if (this.isAtEnd()) this.follow();
      else this.hasNew.set(this.last() !== this.seen);
    }, still);
  }

  protected toEnd(): void {
    this.put(this.scrollOf().nativeElement.scrollHeight);
    this.scrolled();
  }

  private put(at: number): void {
    const scroll = this.scrollOf().nativeElement;
    scroll.scrollTop = at;
    this.putAt = scroll.scrollTop;
  }

  protected moves(): void {
    this.hasMoved = true;
    this.movedAt = performance.now();
  }

  protected scrolled(): void {
    const scroll = this.scrollOf().nativeElement;
    const { scrollTop, clientHeight, scrollHeight } = scroll;
    if (scrollTop !== this.putAt) this.movedAt = performance.now();
    this.atTop = partAtTop(scroll);
    const isAtEnd = scrollTop + clientHeight >= scrollHeight - HAIR_PX;
    this.isAtEnd.set(isAtEnd);
    this.conversation().isAtEnd = isAtEnd;
    if (isAtEnd) {
      this.seen = this.last();
      this.hasNew.set(false);
    }
  }

  // ----- Keys -----

  /** As long as something scrolls, the arrow keys scroll it. After that they lead out, as everywhere: see Shell. */
  protected keepKey(event: KeyboardEvent): void {
    const { key, target } = event;
    const scroll = this.scrollOf().nativeElement;
    this.moves();
    if (canScroll(scroll, key)) return event.stopPropagation();
    if (!(target instanceof HTMLElement) || target === scroll) return;
    const { scrollLeft, scrollWidth, clientWidth } = target;
    const canGo =
      key === 'ArrowLeft'
        ? scrollLeft > 0
        : key === 'ArrowRight' && scrollLeft + clientWidth < scrollWidth - 1;
    if (canGo) event.stopPropagation();
  }

  protected leave(event: Event): void {
    if (event.defaultPrevented || this.notices.isOpen()) return;
    event.preventDefault();
    if (this.view.isWhole()) this.view.fillWindow(false);
    else this.view.close();
  }
}

/** The first paragraph, or whatever it is, at the top of what is on the screen. */
function partAtTop(scroll: HTMLElement) {
  const { left, top } = scroll.getBoundingClientRect();
  const row = scroll.querySelector('.session-row > :last-child');
  if (!row) return null;
  // In the column of the text, where every part begins.
  const x = Math.max(left, row.getBoundingClientRect().left) + HAIR_PX;
  for (const below of [HAIR_PX, 20, 40]) {
    const part = scroll.ownerDocument
      .elementFromPoint?.(x, top + below)
      ?.closest('.message > *, .message li, .session-row');
    if (part && scroll.contains(part))
      return { part, by: part.getBoundingClientRect().top - top };
  }
  return null;
}

/** For the place over the board: the session that is open, or nothing. */
@Component({
  selector: 'mc-session-open',
  imports: [SessionView],
  template: `
    @for (one of open(); track one.id) {
      <mc-session [id]="one.id" [conversation]="one.conversation" />
    }
  `,
})
export class SessionOpen {
  private readonly view = inject(OpenSession);
  /** As a list, so that another session is another view: it opens with its own steps and its own last word. */
  protected readonly open = computed(() => {
    const open = this.view.current();
    return open ? [open] : [];
  });

  constructor() {
    const { sessions } = inject(Hub);
    const injector = inject(Injector);
    const document = inject(DOCUMENT);
    let last: { id: string; spot: number } | null = null;
    // The focus goes back to the tile, or to the one on its spot then.
    effect(() => {
      const id = this.view.current()?.id;
      if (id !== undefined) {
        const spot = untracked(sessions).findIndex((one) => one.id === id);
        last = { id, spot };
        return;
      }
      if (!last) return;
      const { id: closed, spot } = last;
      last = null;
      afterNextRender(
        () => {
          const { activeElement, body } = document;
          if (activeElement && activeElement !== body) return;
          const tiles = [
            ...document.querySelectorAll<HTMLElement>('.under mc-tile'),
          ];
          (
            tiles.find((tile) => tile.dataset['session'] === closed) ??
            tiles[spot] ??
            tiles.at(-1) ??
            document.querySelector<HTMLElement>('.under mc-board')
          )?.focus();
        },
        { injector }
      );
    });
  }
}
