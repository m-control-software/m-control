import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  InjectionToken,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import {
  Columns,
  type DemoHub,
  type DemoOptions,
  type DropMode,
  type Session,
  type Spots,
  place,
  settle,
} from '@m-control/contracts';
import { Board } from './board';
import { Lane } from './lane';
import { WidgetHost } from './widget-host';

export const HUB = new InjectionToken<DemoHub>('hub');
export const OPTIONS = new InjectionToken<DemoOptions>('options');

@Component({
  selector: 'mc-app',
  imports: [Board, Lane, WidgetHost],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.phone]': 'options.phone',
    '[attr.data-motion]': "options.still ? 'off' : 'on'",
  },
  template: `
    @if (options.widget; as w) {
      <mc-widget-host [kind]="w.kind" [settings]="w.settings"></mc-widget-host>
    } @else {
      <div class="stage" [attr.data-m]="options.theme">
        @if (options.phone) {
          <div class="bar">
            @for (m of modes; track m.mode) {
              <button
                [attr.aria-pressed]="mode() === m.mode"
                (click)="mode.set(m.mode)"
              >
                {{ m.label }}
              </button>
            }
            <button class="again" (click)="again()">Od nowa</button>
          </div>
        }
        <div class="ui strip">
          @if (!options.alone) {
            <aside
              mcLane
              [sessions]="sessions()"
              (opened)="open($event)"
            ></aside>
          }
          <div
            mcBoard
            class="board"
            [spots]="spots()"
            [sessions]="byId()"
            [columns]="columns()"
            [mode]="mode()"
            (dropped)="move($event.from, $event.to)"
            (opened)="open($event)"
          ></div>
          <div class="opened">{{ opened() }}</div>
        </div>
        @if (options.phone) {
          <div class="say">
            {{
              opened()
                ? 'Otwarto: ' + opened()
                : 'Przytrzymaj kafelek, żeby go przenieść. Dotknij, żeby otworzyć.'
            }}
          </div>
        }
      </div>
    }
  `,
})
export class App {
  protected readonly options = inject(OPTIONS);
  private readonly hub = inject(HUB);
  private readonly shape = new Columns(this.options);
  protected readonly columns = signal(this.shape.now());
  protected readonly modes: { mode: DropMode; label: string }[] = [
    { mode: 'swap', label: 'Zamiana miejsc' },
    { mode: 'insert', label: 'Rozsuwanie' },
  ];

  protected readonly sessions = signal(this.hub.list());
  protected readonly mode = signal(this.options.mode);
  protected readonly opened = signal('');
  protected readonly byId = computed(
    () => new Map(this.sessions().map((s) => [s.id, s]))
  );
  private readonly ids = computed(() => this.sessions().map((s) => s.id));
  // A new session takes a spot, and keeps it.
  protected readonly spots = linkedSignal<string[], Spots>({
    source: this.ids,
    computation: (ids, before) => (before ? settle(before.value, ids) : ids),
  });

  constructor() {
    const stop = this.hub.subscribe(() => this.sessions.set(this.hub.list()));
    const still = this.shape.subscribe(() =>
      this.columns.set(this.shape.now())
    );
    inject(DestroyRef).onDestroy(() => {
      stop();
      still();
    });
  }

  protected open(s: Session): void {
    this.opened.set(s.title);
  }

  protected move(from: number, to: number): void {
    this.spots.update((spots) => place(spots, from, to, this.mode()));
  }

  protected again(): void {
    this.spots.set(this.ids());
    this.opened.set('');
  }
}
