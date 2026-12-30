import {
  Component,
  DestroyRef,
  afterRenderEffect,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';

interface Tip {
  tile: HTMLElement;
  /** It goes with the mouse, or with the focus of the keyboard. */
  by: 'mouse' | 'keyboard';
  names: readonly string[];
  /** Where it is in the board, in per cent: below or above the tile, from its left or its right end. */
  at: Partial<Record<'top' | 'bottom' | 'left' | 'right', number>>;
}

let count = 0;

/**
 * The whole names of a tile, where they are cut: for the mouse over it and for the keyboard on it. Never
 * for a finger, which would cover it and has no way to be only over something.
 *
 * One for the whole board, beside what scrolls in it.
 */
@Component({
  selector: 'mc-tile-tip',
  template: `
    @if (tip(); as shown) {
      <div
        class="tip"
        role="tooltip"
        [id]="id"
        [style.top.%]="shown.at.top"
        [style.bottom.%]="shown.at.bottom"
        [style.left.%]="shown.at.left"
        [style.right.%]="shown.at.right"
      >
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
  protected readonly tip = signal<Tip | null>(null);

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
    });
    // After the names have been fitted: see fit.ts.
    afterRenderEffect({
      read: () => {
        this.sessions();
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
    if (tip) this.show(tip.tile.isConnected ? tip.tile : null, tip.by);
  }

  private show(tile: HTMLElement | null, by: Tip['by']): void {
    const names = tile ? cutNames(tile) : [];
    if (!tile || names.length === 0) return this.hide();
    if (this.tip()?.tile !== tile) this.hide();
    const { left, right, top, bottom, width, height } =
      this.board().parentElement!.getBoundingClientRect();
    const box = tile.getBoundingClientRect();
    const isBelow = bottom - box.bottom >= box.top - top;
    const isLeft = box.left - left <= right - box.right;
    this.tip.set({
      tile,
      by,
      names,
      at: {
        ...(isBelow
          ? { top: ((box.bottom - top) / height) * 100 }
          : { bottom: ((bottom - box.top) / height) * 100 }),
        ...(isLeft
          ? { left: ((box.left - left) / width) * 100 }
          : { right: ((right - box.right) / width) * 100 }),
      },
    });
    tile.setAttribute('aria-describedby', this.id);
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
