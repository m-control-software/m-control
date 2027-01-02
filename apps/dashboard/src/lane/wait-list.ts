import {
  ApplicationRef,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  afterRenderEffect,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import type { AgentSession } from '@m-control/contracts';
import { Fit, Fitter } from '../tile/fit';
import { WaitLine } from './wait-line';
import { type RowsFor, rowsFor, waitsOf } from './waits';
import { moreWait, waitRow } from './words';

/**
 * The list of the lane: each session that waits, the oldest first. It has as many rows as there is room for, and the
 * newest wait always has one. Where there is no room for two, one line says it all, and `isLow` tells the top of the
 * lane to step back.
 *
 * B-209 adds the bar of a wait, the alerts and what is done or has failed.
 */
@Component({
  selector: 'mc-wait-list',
  imports: [Fit, WaitLine],
  providers: [Fitter],
  host: {
    '[class.is-empty]': 'waits().length === 0',
    '[class.is-low]': 'isLow()',
    '[style.--waits]': 'waits().length',
  },
  template: `
    @if (isLow()) {
      <mc-wait-line
        [sessions]="sessions()"
        [now]="now()"
        (opened)="opened.emit($event)"
      />
    } @else if (waits().length > 0) {
      <ul>
        @for (one of shown(); track one.id) {
          @if (one.hidden) {
            <li class="waits-more">{{ one.hidden }}</li>
          }
          <li class="waits-item">
            <button
              type="button"
              class="waits-row"
              [attr.aria-label]="one.label"
              [attr.aria-current]="one.id === openId() ? 'true' : null"
              (click)="opened.emit(one.id)"
            >
              <span class="waits-time">{{ one.time }}</span>
              <span class="waits-words">
                <span class="waits-name" data-user [mcFit]="one.name"></span>
                <span class="waits-says" [mcFit]="one.says"></span>
              </span>
            </button>
          </li>
        }
      </ul>
    }
    <i #row class="waits-ruler"></i>
    <i #more class="waits-ruler is-more"></i>
  `,
})
export class WaitList {
  /** With a default: the lane asks for `isLow` before the first ones are here. */
  readonly sessions = input<readonly AgentSession[]>([]);
  readonly now = input.required<number>();
  /** The session that is open beside it. */
  readonly openId = input<string | null>(null);
  readonly opened = output<string>();

  private readonly here =
    inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly app = inject(ApplicationRef);
  private readonly destroyed = inject(DestroyRef);
  private readonly rowOf = viewChild.required<ElementRef<HTMLElement>>('row');
  private readonly moreOf = viewChild.required<ElementRef<HTMLElement>>('more');

  /** What the room is for. Until it is measured, every wait has a row. */
  private readonly rows = signal<RowsFor>(
    { is: 'all' },
    { equal: (a, b) => JSON.stringify(a) === JSON.stringify(b) }
  );
  protected readonly waits = computed(() => waitsOf(this.sessions()));
  readonly isLow = computed(
    () => this.waits().length > 0 && this.rows().is === 'line'
  );
  protected readonly shown = computed(() => {
    const waits = this.waits();
    const rows = this.rows();
    const all = this.sessions();
    const most = rows.is === 'some' ? rows.first + 1 : waits.length;
    const shown =
      most >= waits.length
        ? waits
        : [...waits.slice(0, most - 1), waits.at(-1)!];
    const hidden = waits.length - shown.length;
    return shown.map((one, i) => ({
      id: one.id,
      hidden: hidden > 0 && i === shown.length - 1 ? moreWait(hidden) : '',
      ...waitRow(one, all, this.now()),
    }));
  });

  constructor() {
    afterNextRender(() => {
      const watch = new ResizeObserver(() => this.measure());
      // Its parent has the room, and what is above it in the lane takes some of it.
      for (const one of [this.here.parentElement!, this.rowOf().nativeElement])
        watch.observe(one);
      this.destroyed.onDestroy(() => watch.disconnect());
      const window = this.here.ownerDocument.defaultView!;
      const resized = () => this.measure();
      window.addEventListener('resize', resized);
      this.destroyed.onDestroy(() =>
        window.removeEventListener('resize', resized)
      );
    });
    // Another number of waits, and what the top of the lane says then.
    afterRenderEffect(() => {
      this.waits();
      // After this drawing, and before anybody sees it.
      queueMicrotask(() => this.measure());
    });
  }

  /**
   * With the whole top of the lane in its place, or a lane that is low once would always be. Nobody sees a step in
   * between: it is all before the next picture.
   */
  private measure(): void {
    if (this.destroyed.destroyed) return;
    if (this.rows().is === 'line') {
      this.rows.set({ is: 'all' });
      this.app.tick();
    }
    const heightOf = (one: HTMLElement) => one.getBoundingClientRect().height;
    const row = heightOf(this.rowOf().nativeElement);
    if (!(row > 0)) return;
    this.rows.set(
      rowsFor(this.waits().length, {
        room: heightOf(this.here),
        row,
        more: heightOf(this.moreOf().nativeElement),
      })
    );
    this.app.tick();
  }
}
