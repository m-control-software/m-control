import { LiveAnnouncer } from '@angular/cdk/a11y';
import {
  DestroyRef,
  ElementRef,
  Injector,
  type Signal,
  afterNextRender,
  effect,
  inject,
  signal,
} from '@angular/core';
import {
  type Direction,
  HOLD_MS,
  HOLD_TOLERANCE_PX,
  MOUSE_DISTANCE_PX,
  type Spots,
  say,
  step,
} from '@m-control/contracts';

export interface Drag {
  readonly id: string;
  readonly from: number;
  /** The spot it would go to, or null outside of the board. */
  readonly to: number | null;
  readonly by: 'pointer' | 'keyboard';
}

interface Press {
  readonly pointer: number;
  readonly id: string;
  readonly tile: HTMLElement;
  readonly x: number;
  readonly y: number;
  readonly hold?: ReturnType<typeof setTimeout>;
  lifted: boolean;
}

const ARROWS: Record<string, Direction> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
};

/** After a drag, a click this soon belongs to it. */
const CLICK_MS = 300;
const DROP_MS = 250;

/**
 * Drags tiles between the spots of a board, by touch, mouse and keyboard. A tile is
 * an element with `data-id` inside of the host. Only the first finger counts.
 */
export class SpotDrag {
  private readonly current = signal<Drag | null>(null);
  readonly drag = this.current.asReadonly();

  private readonly host: HTMLElement = inject(ElementRef).nativeElement;
  private readonly announcer = inject(LiveAnnouncer);
  private readonly injector = inject(Injector);
  private press: Press | null = null;
  private endedAt = -Infinity;
  /** A button or finger that is still down after Escape. */
  private escaped: number | null = null;

  constructor(
    private readonly spots: Signal<Spots>,
    private readonly columns: Signal<number>,
    private readonly title: (id: string) => string,
    private readonly drop: (from: number, to: number) => void
  ) {
    const listening = new AbortController();
    const { signal: until } = listening;
    const on = <K extends keyof WindowEventMap>(
      target: Window | HTMLElement,
      type: K,
      listener: (event: WindowEventMap[K]) => void,
      capture = false
    ) =>
      target.addEventListener(type, listener as EventListener, {
        signal: until,
        capture,
      });
    on(this.host, 'pointerdown', (e) => this.down(e));
    on(this.host, 'keydown', (e) => this.key(e), true);
    on(this.host, 'focusout', () => this.blurred());
    on(this.host, 'click', (e) => this.click(e), true);
    on(this.host, 'contextmenu', (e) => e.preventDefault());
    // Otherwise the browser takes a drop on the move for a fling, and the next tap
    // only stops that: no click. A finger's events go to the tile it started on.
    this.host.addEventListener(
      'touchmove',
      (e) => {
        if (this.press?.lifted) e.preventDefault();
      },
      { signal: until, passive: false }
    );
    on(window, 'pointermove', (e) => this.move(e));
    on(window, 'pointerup', (e) => this.up(e));
    on(window, 'pointercancel', (e) => this.isPress(e) && this.cancel());
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.press?.hold);
      listening.abort();
    });

    // The dragged session has ended.
    effect(() => {
      const d = this.current();
      if (d && this.spots()[d.from] !== d.id) this.finish();
    });
  }

  // ----- Pointer -----

  private isPress(e: PointerEvent): boolean {
    return e.pointerId === this.press?.pointer;
  }

  private down(e: PointerEvent): void {
    const tile = (e.target as Element).closest<HTMLElement>('[data-id]');
    if (!tile || this.press || this.current() || e.button !== 0) return;
    this.endedAt = -Infinity;
    this.escaped = null;
    const press = {
      pointer: e.pointerId,
      id: tile.dataset['id']!,
      tile,
      x: e.clientX,
      y: e.clientY,
      lifted: false,
    };
    this.press =
      e.pointerType === 'mouse'
        ? press
        : { ...press, hold: setTimeout(() => this.liftPressed(), HOLD_MS) };
  }

  private liftPressed(): void {
    const press = this.press!;
    // The session has ended during the hold.
    if (!press.tile.isConnected) return this.release();
    press.lifted = true;
    // Keeps a mouse that leaves the window. A finger is captured anyway.
    press.tile.setPointerCapture(press.pointer);
    this.lift(press.id, 'pointer');
  }

  private move(e: PointerEvent): void {
    const press = this.press;
    if (!press || !this.isPress(e)) return;
    const [dx, dy] = [e.clientX - press.x, e.clientY - press.y];
    if (!press.lifted) {
      const far = Math.hypot(dx, dy);
      if (press.hold !== undefined) {
        if (far > HOLD_TOLERANCE_PX) this.release();
        return;
      }
      if (far < MOUSE_DISTANCE_PX) return;
      this.liftPressed();
    }
    // Not through a signal: it changes with every frame.
    press.tile.style.translate = `${dx}px ${dy}px`;
    this.over(this.spotAt(e.clientX, e.clientY));
  }

  private up(e: PointerEvent): void {
    // Its click comes now, however long ago Escape was.
    if (e.pointerId === this.escaped) this.endedAt = performance.now();
    if (!this.isPress(e)) return;
    if (this.press!.lifted) this.end();
    else this.release();
  }

  private spotAt(x: number, y: number): number | null {
    const box = this.host.getBoundingClientRect();
    const columns = this.columns();
    const rows = this.spots().length / columns;
    const column = Math.floor(((x - box.left) / box.width) * columns);
    const row = Math.floor(((y - box.top) / box.height) * rows);
    const inside = column >= 0 && column < columns && row >= 0 && row < rows;
    return inside ? row * columns + column : null;
  }

  /** The click that a browser sends after a drag must not open the session. */
  private click(e: MouseEvent): void {
    if (this.current() || e.timeStamp - this.endedAt < CLICK_MS) {
      e.stopPropagation();
      e.preventDefault();
    }
  }

  // ----- Keyboard -----

  private key(e: KeyboardEvent): void {
    const d = this.current();
    if (!d) {
      const id = (e.target as HTMLElement).dataset['id'];
      if (e.key !== ' ' || !id || this.press) return;
      this.lift(id, 'keyboard');
    } else if (e.key === 'Escape') {
      this.escaped = this.press?.pointer ?? null;
      this.cancel();
    } else if (d.by === 'keyboard' && (e.key === ' ' || e.key === 'Enter')) {
      this.end();
    } else if (d.by === 'keyboard' && ARROWS[e.key]) {
      const size = this.spots().length;
      this.over(step(d.to ?? d.from, ARROWS[e.key], size, this.columns()));
    }
    // While a tile is lifted, no other key does anything.
    e.preventDefault();
    e.stopPropagation();
  }

  /** Without the focus, no key could drop the tile or put it back. */
  private blurred(): void {
    if (this.current()?.by === 'keyboard') this.cancel(false);
  }

  // ----- Both -----

  private lift(id: string, by: Drag['by']): void {
    const from = this.spots().indexOf(id);
    this.current.set({ id, from, to: from, by });
    void this.announcer.announce(say.lifted(this.title(id), from));
  }

  private over(to: number | null): void {
    const d = this.current();
    if (!d || d.to === to) return;
    this.current.set({ ...d, to });
    if (to !== null)
      void this.announcer.announce(say.over(this.title(d.id), to));
  }

  private end(): void {
    const d = this.current();
    if (!d || d.to === null) return this.cancel();
    this.finish();
    this.drop(d.from, d.to);
    void this.announcer.announce(say.dropped(this.title(d.id), d.to));
  }

  private cancel(refocus = true): void {
    const d = this.current();
    this.finish(refocus);
    if (d)
      void this.announcer.announce(say.cancelled(this.title(d.id), d.from));
  }

  private finish(refocus = true): void {
    const d = this.current();
    const from = this.press?.tile.getBoundingClientRect();
    this.release();
    this.current.set(null);
    if (!d) return;
    this.endedAt = performance.now();
    afterNextRender(
      () => {
        const tile = this.host.querySelector<HTMLElement>(
          `[data-id="${d.id}"]`
        );
        // The tile may have moved in the DOM, and that takes the focus away.
        if (d.by === 'keyboard') {
          if (refocus) tile?.focus();
        } else if (tile && from) this.glide(tile, from);
      },
      { injector: this.injector }
    );
  }

  /** From where the finger let go to its spot. */
  private glide(tile: HTMLElement, from: DOMRect): void {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const to = tile.getBoundingClientRect();
    const x = from.x + from.width / 2 - to.x - to.width / 2;
    const y = from.y + from.height / 2 - to.y - to.height / 2;
    tile.animate(
      { translate: [`${x}px ${y}px`, '0 0'], zIndex: [9, 9] },
      { duration: DROP_MS, easing: 'ease' }
    );
  }

  private release(): void {
    clearTimeout(this.press?.hold);
    this.press?.tile.style.removeProperty('translate');
    this.press = null;
  }
}
