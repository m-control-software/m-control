import {
  ApplicationRef,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  afterRenderEffect,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import type { AgentSession } from '@m-control/contracts';
import {
  SPOTS,
  STATUSES,
  WAIT_LIMITS,
  boardPlan,
  type LayoutId,
} from '@m-control/tokens';
import { Fitter } from './fit';
import { Tile } from './tile';
import { TileTip } from './tip';
import { hiddenWords, type WaitLimits } from './words';

/** The kind of tile changes with the number of sessions only when nobody has touched the board for so long. */
const UNTOUCHED_MS = 10_000;
const TOUCHES = ['pointerdown', 'pointermove', 'wheel', 'scroll', 'keydown'];

/** The room of the board: `whole` has the scroll bar in it, when there is one. In units. */
interface Room {
  layout: LayoutId;
  whole: number;
  inside: number;
  height: number;
}
const NO_ROOM: Room = { layout: 'desktop', whole: 0, inside: 0, height: 0 };

/** Two of them with the same values are one. */
const isSame = <T extends object>(a: T, b: T) =>
  (Object.keys(a) as (keyof T)[]).every((key) => a[key] === b[key]);

/** How wide the ruler of the board is, in units. */
const RULER = 40;

/**
 * The board: every session on its spot, in the order of the hub. It has the size of what it is in, and
 * the layout of the nearest `data-layout`.
 */
@Component({
  selector: 'mc-tiles',
  imports: [Tile, TileTip],
  providers: [Fitter],
  template: `
    <div
      #board
      class="board"
      [class.is-scrolling]="plan().scrolls"
      [style.--columns]="plan().columns"
      [style.--row]="plan().rowHeight"
    >
      @for (
        session of shown();
        track session.hubId + session.id;
        let i = $index
      ) {
        <mc-tile
          [session]="session"
          [now]="now()"
          [silentSince]="silentSince()"
          [limits]="limits()"
          [isCompact]="plan().density === 'compact'"
          [isJoined]="isJoined(i)"
          (opened)="opened.emit($event)"
        />
      }
      @if (hidden(); as says) {
        <div class="spot">
          <p class="spot-is">{{ says.is }}</p>
          @if (says.more) {
            <p>{{ says.more }}</p>
          }
        </div>
      }
      @for (spot of free(); track $index) {
        <div class="spot"></div>
      }
    </div>
    <mc-tile-tip [board]="board" [sessions]="shown()" />
    <i #ruler class="ruler" [style.--length]="rulerUnits"></i>
    <i #letters class="ruler-letters"></i>
  `,
})
export class Tiles {
  readonly sessions = input.required<readonly AgentSession[]>();
  readonly now = input.required<number>();
  /** When the hub was heard, if it does not answer now. null: it does. */
  readonly silentSince = input<number | null>(null);
  /** Those of the hub. Without one, those of the design. */
  readonly limits = input<WaitLimits>(WAIT_LIMITS);
  /** The id of the session that somebody wants to see. */
  readonly opened = output<string>();

  private readonly here =
    inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly app = inject(ApplicationRef);
  private readonly injector = inject(Injector);
  private readonly fitter = inject(Fitter);
  private readonly destroyed = inject(DestroyRef);
  protected readonly rulerUnits = RULER;
  private readonly boardOf =
    viewChild.required<ElementRef<HTMLElement>>('board');
  private readonly rulerOf =
    viewChild.required<ElementRef<HTMLElement>>('ruler');
  private readonly lettersOf =
    viewChild.required<ElementRef<HTMLElement>>('letters');

  private readonly room = signal(NO_ROOM, { equal: isSame });
  /** Whether it is a board for more than 8. */
  private readonly isMany = signal(false);

  protected readonly plan = computed(
    () => {
      const { layout, whole, inside, height } = this.room();
      const count = Math.min(this.sessions().length, SPOTS.many);
      const planFor = (width: number) =>
        boardPlan(layout, count, width, height, this.isMany());
      // By the whole width first, or a board that got a scroll bar would never lose it again.
      const plan = planFor(whole);
      return plan.scrolls ? planFor(inside) : plan;
    },
    { equal: isSame }
  );
  /** The last spot is for those that have none. */
  protected readonly shown = computed(() => {
    const all = this.sessions();
    return all.length > SPOTS.many ? all.slice(0, SPOTS.many - 1) : all;
  });
  protected readonly hidden = computed(() => {
    const rest = this.sessions().slice(this.shown().length);
    if (rest.length === 0) return null;
    const count = (isIt: (one: AgentSession) => boolean) =>
      rest.filter(isIt).length;
    return hiddenWords(
      rest.length,
      this.silentSince() === null
        ? {
            waiting: count(({ status }) => STATUSES[status].needsYou),
            unclear: count(
              ({ status }) => status === 'stale' || status === 'unknown'
            ),
          }
        : null
    );
  });
  protected readonly free = computed(() => {
    const taken = this.shown().length + (this.hidden() ? 1 : 0);
    return Array<null>(Math.max(0, this.plan().spots - taken)).fill(null);
  });

  constructor() {
    this.followNumber();
    this.keepFocus();
    afterNextRender(() => this.followRoom());
    // At once, and not only when the browser tells the new widths: nobody finds a text that is cut.
    afterRenderEffect(() => {
      this.plan();
      this.room();
      this.fitter.fitAll();
    });
  }

  protected isJoined(i: number): boolean {
    const { project } = this.shown()[i];
    return (
      i % this.plan().columns > 0 &&
      project !== null &&
      this.shown()[i - 1].project === project
    );
  }

  /** The kind of board follows the number of sessions, and waits while somebody uses it. */
  private followNumber(): void {
    let touchedAt = -Infinity;
    let later: ReturnType<typeof setTimeout> | undefined;
    const follow = () => {
      clearTimeout(later);
      const isMany = this.sessions().length > SPOTS.few;
      if (isMany === this.isMany()) return;
      const wait = touchedAt + UNTOUCHED_MS - Date.now();
      if (wait > 0) later = setTimeout(follow, wait);
      else this.isMany.set(isMany);
    };
    effect(() => {
      this.sessions();
      untracked(follow);
    });
    // Not as listeners of Angular: a finger that moves changes nothing on the page.
    const touch = () => (touchedAt = Date.now());
    for (const type of TOUCHES)
      this.here.addEventListener(type, touch, { capture: true, passive: true });
    this.destroyed.onDestroy(() => clearTimeout(later));
  }

  /**
   * A tile that has the focus gives it to the one that is on its spot then, or to the last one. Without
   * that it would be nobody's, and the next arrow key would begin at the top of the page.
   */
  private keepFocus(): void {
    const { ownerDocument } = this.here;
    const tiles = () => [...this.here.querySelectorAll<HTMLElement>('mc-tile')];
    // This runs before the tiles are drawn anew.
    effect(() => {
      this.shown();
      const { activeElement } = ownerDocument;
      const at = tiles().findIndex((tile) => tile === activeElement);
      if (at < 0) return;
      const tile = tiles()[at];
      afterNextRender(
        () => {
          // It also loses it when it only gets another spot.
          if (ownerDocument.activeElement === tile) return;
          (tile.isConnected ? tile : (tiles()[at] ?? tiles().at(-1)))?.focus();
        },
        { injector: this.injector }
      );
    });
  }

  /** Measures the board now, and whenever its size, the size of a unit or the font changes. */
  private followRoom(): void {
    const board = this.boardOf().nativeElement;
    const ruler = this.rulerOf().nativeElement;
    const letters = this.lettersOf().nativeElement;
    const widthOf = (element: Element) => element.getBoundingClientRect().width;
    const measure = () => {
      const unit = widthOf(ruler) / RULER;
      if (!(unit > 0)) return;
      const { width, height } = this.here.getBoundingClientRect();
      const bar = board.offsetWidth - board.clientWidth;
      const layout = this.here.closest<HTMLElement>('[data-layout]')?.dataset[
        'layout'
      ] as LayoutId | undefined;
      this.room.set({
        layout: layout ?? NO_ROOM.layout,
        whole: width / unit,
        inside: (width - bar) / unit,
        height: height / unit,
      });
    };
    let font = widthOf(letters);
    const watch = new ResizeObserver(() => {
      measure();
      // Now, and not in the next frame: this one would show the board of the window before.
      this.app.tick();
      if (font !== widthOf(letters)) this.fitter.fitAll();
      font = widthOf(letters);
    });
    for (const one of [this.here, board, ruler, letters]) watch.observe(one);
    // Chrome can tell the observer a frame or two after the window has changed, and would draw the board of
    // the window before in them. This event is the first that the page hears of it.
    const window = this.here.ownerDocument.defaultView!;
    const resized = () => {
      // First the layout of the page, which the size of the board follows.
      this.app.tick();
      measure();
      this.app.tick();
    };
    window.addEventListener('resize', resized);
    this.destroyed.onDestroy(() => {
      watch.disconnect();
      window.removeEventListener('resize', resized);
    });
    measure();
  }
}
