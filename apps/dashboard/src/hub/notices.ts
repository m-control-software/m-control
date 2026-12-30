import {
  Component,
  ElementRef,
  Injectable,
  afterRenderEffect,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import type { Notice } from '@m-control/contracts';
import { Hub } from './hub';
import { TodoText } from './todo';
import { NOTICES, rowFor } from './words';

/** As a takeover: a finger that is on its way to a tile must not close what comes in between. */
const STILL_MS = 1000;

/** The row and the opened view are in two places of the shell, and this is what they share. */
@Injectable({ providedIn: 'root' })
export class NoticesView {
  private readonly hub = inject(Hub);
  readonly kinds = this.hub.notices;
  private readonly wasOpened = signal(false);
  readonly isOpen = computed(() => this.wasOpened() && this.kinds().length > 0);

  constructor() {
    // Or it would open by itself with the next notice.
    effect(() => {
      if (this.kinds().length === 0) this.wasOpened.set(false);
    });
  }

  open(): void {
    this.wasOpened.set(true);
  }
  close(...kinds: Notice['kind'][]): void {
    for (const kind of kinds) this.hub.close(kind);
  }
}

/** For the list of the lane: one row that names what was wrong when the hub was started. */
@Component({
  selector: 'mc-notices',
  host: { tabindex: '-1' },
  template: `
    @if (view.kinds().length > 0) {
      <button
        #row
        type="button"
        class="btn is-line notice-row"
        aria-haspopup="dialog"
        [attr.aria-expanded]="view.isOpen()"
        (click)="view.open()"
      >
        <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 11.2v4.6M12 8v.05" />
        </svg>
        <span class="notice-row-is">{{ label() }}</span>
        <span>Read</span>
      </button>
    }
  `,
})
export class Notices {
  protected readonly view = inject(NoticesView);
  protected readonly label = computed(() => rowFor(this.view.kinds()));
  private readonly row = viewChild<ElementRef<HTMLElement>>('row');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    let wasOpen = false;
    afterRenderEffect(() => {
      const isOpen = this.view.isOpen();
      // The row is gone with the last notice. Then the next Tab goes on from its place in the lane.
      if (wasOpen && !isOpen)
        (this.row() ?? this.host).nativeElement.focus({ preventScroll: true });
      wasOpen = isOpen;
    });
  }
}

/** For the layer over the board: the whole text of each notice, and what closes it. */
@Component({
  selector: 'mc-notices-open',
  imports: [TodoText],
  host: { '(document:keydown.escape)': 'closeAll($event)' },
  template: `
    @if (view.isOpen()) {
      <div class="notices" role="dialog" aria-label="Notices of the hub">
        <div class="notices-list">
          @for (notice of notices(); track notice.kind) {
            <section class="notice">
              <div class="notice-text" tabindex="-1" #text>
                <h2 class="notice-is">{{ notice.says.is }}</h2>
                <p>{{ notice.says.more }}</p>
                <p><mc-todo [parts]="notice.says.todo" /></p>
              </div>
              <button
                type="button"
                class="btn"
                [attr.aria-label]="'Got it: ' + notice.says.is"
                (click)="gotIt(notice.kind)"
              >
                Got it
              </button>
            </section>
          }
        </div>
      </div>
    }
  `,
})
export class NoticesOpen {
  protected readonly view = inject(NoticesView);
  protected readonly notices = computed(() =>
    this.view.kinds().map((kind) => ({ kind, says: NOTICES[kind] }))
  );
  private readonly text = viewChild<ElementRef<HTMLElement>>('text');
  private stillSince = 0;

  constructor() {
    // When it opens, and again when one is closed: the others have moved then.
    afterRenderEffect(() => {
      this.view.kinds();
      if (!this.view.isOpen()) return;
      this.stillSince = performance.now();
      this.text()?.nativeElement.focus({ preventScroll: true });
    });
  }

  protected gotIt(kind: Notice['kind']): void {
    if (performance.now() - this.stillSince >= STILL_MS) this.view.close(kind);
  }
  protected closeAll(event: Event): void {
    if (!this.view.isOpen()) return;
    // The settings below would close too.
    event.preventDefault();
    this.view.close(...this.view.kinds());
  }
}
