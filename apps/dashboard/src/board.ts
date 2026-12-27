import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import {
  type DropMode,
  type Session,
  type Spots,
  cellArea,
  shownAt,
  tileClass,
} from '@m-control/contracts';
import { SessionTile } from './session-tile';
import { type Drag, SpotDrag } from './spot-drag';

@Component({
  selector: '.board[mcBoard]',
  imports: [SessionTile],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class]': "'g' + spots().length",
    '[class.is-dragging]': 'drag() !== null',
  },
  template: `
    @for (t of tiles(); track t.key) {
      @if (t.s; as s) {
        <article
          data-open
          tabindex="0"
          role="button"
          [attr.data-id]="s.id"
          [class]="t.class"
          [class.lifted]="drag()?.id === s.id"
          [style.--dx]="t.dx"
          [style.--dy]="t.dy"
          [mcSessionTile]="s"
          (click)="opened.emit(s)"
          (keydown.enter)="opened.emit(s)"
        ></article>
      } @else {
        <div class="spot"></div>
      }
    }
    @for (t of tiles(); track t.spot) {
      <div
        class="cell"
        [class.to]="drag()?.to === t.spot"
        [class.from]="drag()?.from === t.spot && drag()?.to !== t.spot"
        [attr.data-spot]="t.spot"
        [style.grid-area]="area(t.spot)"
      ></div>
    }
  `,
})
export class Board {
  readonly spots = input.required<Spots>();
  readonly sessions = input.required<ReadonlyMap<string, Session>>();
  readonly columns = input.required<number>();
  readonly mode = input.required<DropMode>();
  readonly dropped = output<{ from: number; to: number }>();
  readonly opened = output<Session>();

  protected readonly drag = new SpotDrag(
    this.spots,
    this.columns,
    (id) => this.sessions().get(id)?.title ?? '',
    (from, to) => this.dropped.emit({ from, to })
  ).drag;
  protected readonly tiles = computed(() => {
    const [spots, columns, drag] = [this.spots(), this.columns(), this.drag()];
    const at = (i: number) => this.sessions().get(spots[i] ?? '');
    return spots.map((id, spot) => {
      const s = at(spot);
      const to = this.drawnAt(spot, drag);
      const join =
        spot % columns > 0 &&
        spots.length !== 12 &&
        at(spot - 1)?.repo === s?.repo;
      return {
        key: id ?? `empty-${spot}`,
        spot,
        s,
        class: s ? tileClass(s, join) : '',
        dx: (to % columns) - (spot % columns),
        dy: Math.floor(to / columns) - Math.floor(spot / columns),
      };
    });
  });

  protected area(spot: number): string {
    return cellArea(spot, this.columns());
  }

  private drawnAt(spot: number, drag: Drag | null): number {
    if (!drag || drag.to === null) return spot;
    // Under a finger, the tile follows it instead.
    if (spot === drag.from) return drag.by === 'keyboard' ? drag.to : spot;
    return shownAt(spot, drag.from, drag.to, this.mode());
  }
}
