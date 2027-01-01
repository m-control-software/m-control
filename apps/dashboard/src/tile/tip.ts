import {
  Component,
  DestroyRef,
  ElementRef,
  afterRenderEffect,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

interface Tip {
  tile: HTMLElement;
  /** It goes with the mouse, or with the focus of the keyboard. */
  by: 'mouse' | 'keyboard';
  names: readonly string[];
}

/** So far one key or one turn of the wheel moves names that are higher than the board. */
const STEP_PX = 40;

let count = 0;

/**
 * The whole names of a tile, where they are cut: for the mouse over it and for the keyboard on it. Never
 * for a finger, which would cover it and has no way to be only over something.
 *
 * One for the whole board, beside what scrolls in it, and never outside of that place: it lies over its own
 * tile before it is cut off. Names that are higher than the whole board scroll in it, by the wheel and by
 * the arrow keys, before the board does.
 */
@Component({
  selector: 'mc-tile-tip',
  template: `
    @if (tip(); as shown) {
      <div #box class="tip" role="tooltip" [id]="id">
        @for (name of shown.names; track $index) {
          <p data-user>{{ name }}</p>
        }
      </div>
    }
  `,
  host: { '(document:keydown.escape)': 'escape($event)' },
})
export class TileTip {
  /** What scrolls, with the tiles in it. */
  readonly board = input.required<HTMLElement>();
  /** Another list can mean that the tile is gone, or has another name. */
  readonly sessions = input.required<unknown>();

  protected readonly id = `mc-tip-${++count}`;
  protected readonly tip = signal<Tip | null>(null, {
    equal: (a, b) =>
      a?.tile === b?.tile &&
      a?.by === b?.by &&
      a?.names.join('\n') === b?.names.join('\n'),
  });
  private readonly boxOf = viewChild<ElementRef<HTMLElement>>('box');

  constructor() {
    const listening = new AbortController();
    const { signal } = listening;
    inject(DestroyRef).onDestroy(() => listening.abort());

    // Not as listeners of Angular: most of these events change nothing on the page.
    effect(() => {
      const board = this.board();
      const on = <K extends keyof HTMLElementEventMap>(
        type: K,
        act: (event: HTMLElementEventMap[K]) => void
      ) => board.addEventListener(type, act, { signal, passive: true });
      on('pointerover', ({ target, pointerType }) => {
        if (pointerType === 'mouse') this.show(tileOf(target), 'mouse');
      });
      on('pointerout', ({ pointerType }) => {
        if (pointerType === 'mouse') this.hide();
      });
      on('focusin', ({ target }) => {
        const tile = tileOf(target);
        // Not after a tap, which gives it the focus too.
        if (tile?.matches(':focus-visible')) this.show(tile, 'keyboard');
      });
      on('focusout', () => this.hide());
      on('scroll', () => this.scrolled());
      // These two are not only listened to: they do nothing else as long as the names scroll.
      board.addEventListener(
        'wheel',
        (event) => {
          if (this.scrollNames(Math.sign(event.deltaY))) event.preventDefault();
        },
        { signal }
      );
      board.addEventListener(
        'keydown',
        (event) => {
          const by = { ArrowDown: 1, ArrowUp: -1 }[event.key];
          if (by && this.scrollNames(by)) event.preventDefault();
        },
        { signal }
      );
      const moved = new ResizeObserver(() => this.refresh());
      moved.observe(board.parentElement!);
      signal.addEventListener('abort', () => moved.disconnect());
    });
    // After the names have been fitted: see fit.ts.
    afterRenderEffect({
      read: () => {
        this.sessions();
        this.tip();
        untracked(() => this.refresh());
      },
    });
  }

  protected escape(event: Event): void {
    if (!this.tip()) return;
    event.preventDefault();
    this.hide();
  }

  private scrolled(): void {
    // The mouse is over another tile now, and an arrow key has brought its tile here.
    if (this.tip()?.by === 'mouse') this.hide();
    else this.refresh();
  }

  private refresh(): void {
    const tip = this.tip();
    if (!tip) return;
    this.show(tip.tile.isConnected ? tip.tile : null, tip.by);
    this.place();
  }

  private show(tile: HTMLElement | null, by: Tip['by']): void {
    const names = tile ? cutNames(tile) : [];
    if (!tile || names.length === 0) return this.hide();
    if (this.tip()?.tile !== tile) {
      this.hide();
      this.boxOf()?.nativeElement.scrollTo?.(0, 0);
    }
    this.tip.set({ tile, by, names });
    tile.setAttribute('aria-describedby', this.id);
  }

  /**
   * Below or above the tile, from its left or its right end: where there is more room. Names that are too
   * high for that go beside it, or they would lie over what the tile says. It is known only now how large
   * the names are.
   */
  private place(): void {
    const box = this.boxOf()?.nativeElement;
    const tile = this.tip()?.tile;
    if (!box || !tile) return;
    const area = this.board().parentElement!.getBoundingClientRect();
    const at = tile.getBoundingClientRect();
    box.style.maxWidth = '';
    const gap = parseFloat(getComputedStyle(box).marginTop) || 0;
    const [above, below] = [at.top - area.top, area.bottom - at.bottom];
    const [before, after] = [at.left - area.left, area.right - at.right];
    const isBelow = below >= above;
    const isLeft = before <= after;
    const beside = Math.max(before, after) - gap;
    const isBeside =
      box.offsetHeight + 2 * gap > Math.max(above, below) && beside > 0;
    if (isBeside) box.style.maxWidth = `min(${beside}px, var(--tip-width))`;
    const [width, height] = [box.offsetWidth, box.offsetHeight + 2 * gap];
    const inside = (from: number, most: number) =>
      `${Math.max(0, Math.min(from, most))}px`;
    const top = isBeside ? at.top : isBelow ? at.bottom : at.top - height;
    const left = isBeside
      ? isLeft
        ? at.right + gap
        : at.left - gap - width
      : isLeft
        ? at.left
        : at.right - width;
    box.style.top = inside(top - area.top, area.height - height);
    box.style.left = inside(left - area.left, area.width - width);
  }

  /** Whether there was still something to scroll to on that side. */
  private scrollNames(by: number): boolean {
    const box = this.boxOf()?.nativeElement;
    if (!box) return false;
    const before = box.scrollTop;
    box.scrollTop += by * STEP_PX;
    return box.scrollTop !== before;
  }

  private hide(): void {
    this.tip()?.tile.removeAttribute('aria-describedby');
    this.tip.set(null);
  }
}

const tileOf = (target: EventTarget | null) =>
  target instanceof Element ? target.closest<HTMLElement>('mc-tile') : null;

/** The names of a tile that are cut at this moment, in full. */
function cutNames(tile: HTMLElement): string[] {
  const range = tile.ownerDocument.createRange();
  return [...tile.querySelectorAll<HTMLElement>('[data-user]')].flatMap(
    (name) => {
      // The one without its middle says so itself, and a title loses its end by its style.
      const { full } = name.dataset;
      if (full !== undefined) return [full];
      range.selectNodeContents(name);
      const over =
        range.getBoundingClientRect().width -
        name.getBoundingClientRect().width;
      return over > 0.5 ? [name.textContent] : [];
    }
  );
}
