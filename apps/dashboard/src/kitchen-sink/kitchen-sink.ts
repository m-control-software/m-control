import { Component, input, signal } from '@angular/core';
import type { AgentSession } from '@m-control/contracts';
import { BOARD_GAP, SPOTS, TILE_MIN, type LayoutId } from '@m-control/tokens';
import { Hub } from '../hub/hub';
import { HubGone } from '../hub/hub-gone';
import { LaneNeeds } from '../lane/needs';
import { Now } from '../now';
import { Tiles } from '../tile/tiles';
import { MadeUpPage, PAGES } from './pages';
import {
  boardsOf,
  EVERY_STATUS,
  FAR_TOO_MANY,
  HARDEST,
  HARDEST_SILENT,
  LANES,
  LAST_HOUR,
  LAST_NIGHT,
  MOST,
  NOW,
  ONE,
  TOO_MANY,
} from './sessions';

/** The lane while the hub does not answer: `<mc-hub-gone>` as it is, with a hub that has gone. */
@Component({
  selector: 'mc-lane-of-a-silent-hub',
  imports: [HubGone],
  providers: [
    {
      provide: Hub,
      useValue: {
        state: signal({ is: 'silent' }),
        heard: signal(LAST_NIGHT),
        sessions: signal(ONE),
        isDemo: signal(true),
      },
    },
    { provide: Now, useValue: { now: signal(NOW) } },
  ],
  template: '<mc-hub-gone />',
})
export class LaneOfASilentHub {}

/**
 * A place of a fixed size, in units, with the layout of a whole page in it. scripts/look-page.mjs looks at
 * each of them on every screen: it sets what a unit is, and the font.
 */
@Component({
  selector: 'mc-stage',
  host: {
    class: 'stage',
    '[attr.id]': 'name()',
    '[attr.data-of]': 'layout()',
  },
  template: `
    <div
      class="stage-in"
      [attr.data-layout]="layout()"
      [style.--wide]="size()[0]"
      [style.--high]="size()[1]"
    >
      <ng-content />
    </div>
  `,
})
export class Stage {
  readonly name = input.required<string>();
  readonly layout = input<LayoutId>('strip');
  readonly size = input.required<readonly [number, number]>();
}

/** The board of the Xeneon, beside its lane. */
const STRIP = [272.5, 98] as const;
const wide = (tiles: number, one: number) =>
  tiles * one + (tiles - 1) * BOARD_GAP;
/** A little more, or a rounded width of the browser would be too narrow. */
const HAIR = 0.05;
const { large, compact } = TILE_MIN;
const SMALLEST_LARGE = [
  wide(4, large.width) + HAIR,
  wide(2, large.height) + HAIR,
] as const;
const SMALLEST_COMPACT = [
  wide(5, compact.width) + HAIR,
  wide(4, compact.height) + HAIR,
] as const;

/** A whole window of each design, in units. */
const WHOLE = {
  strip: [355.5, 100],
  desktop: [470, 264],
  ultrawide: [780, 326],
} as const;

interface Case {
  name: string;
  layout: LayoutId;
  size: readonly [number, number];
  sessions: readonly AgentSession[];
  silentSince: number | null;
}
interface Group {
  title: string;
  cases: Case[];
}

const caseOf = (
  name: string,
  sessions: readonly AgentSession[],
  {
    layout = 'strip',
    size = STRIP,
    silentSince = null,
  }: Partial<Omit<Case, 'name' | 'sessions'>> = {}
): Case => ({ name, layout, size, sessions, silentSince });

/** Everything that a tile can say, on as many boards as that takes. */
const hardest = (
  name: string,
  sessions: readonly AgentSession[],
  count: number,
  size: Case['size'],
  silentSince: number | null = null
) =>
  boardsOf(sessions, count).map((board, i) =>
    caseOf(`${name}-${i + 1}`, board, { size, silentSince })
  );
const [first, second] = boardsOf(EVERY_STATUS, SPOTS.few);
const OTHERS = {
  desktop: [387, 108],
  ultrawide: [697, 54],
} as const;

const GROUPS: Group[] = [
  {
    title: 'Every status, large',
    cases: [caseOf('every-status-1', first), caseOf('every-status-2', second)],
  },
  {
    title: 'Every status, compact',
    cases: [caseOf('every-status-compact', MOST)],
  },
  {
    title: 'While the hub does not answer',
    cases: [
      caseOf('silent-1', first, { silentSince: LAST_HOUR }),
      caseOf('silent-2', second, { silentSince: LAST_HOUR }),
      caseOf('silent-compact', MOST, { silentSince: LAST_HOUR }),
    ],
  },
  {
    title: 'One session, and more than there are spots',
    cases: [
      caseOf('one', ONE),
      caseOf('too-many', TOO_MANY),
      caseOf('far-too-many', FAR_TOO_MANY),
      caseOf('too-many-silent', TOO_MANY, { silentSince: LAST_HOUR }),
    ],
  },
  {
    title: 'The other layouts',
    cases: (['desktop', 'ultrawide'] as const).flatMap((layout) => {
      const size = OTHERS[layout];
      return [
        caseOf(`${layout}-large`, first, { layout, size }),
        caseOf(`${layout}-compact`, MOST, { layout, size }),
        caseOf(`${layout}-silent`, MOST, {
          layout,
          size,
          silentSince: LAST_HOUR,
        }),
      ];
    }),
  },
  {
    title: 'The hardest texts, on the Xeneon',
    cases: hardest('strip-large', HARDEST, SPOTS.few, STRIP),
  },
  {
    // What fits here has room on every larger tile.
    title: 'The same on the smallest tiles',
    cases: [
      ...hardest('smallest-large', HARDEST, SPOTS.few, SMALLEST_LARGE),
      ...hardest('smallest-compact', HARDEST, SPOTS.many, SMALLEST_COMPACT),
      ...hardest(
        'smallest-large-silent',
        HARDEST_SILENT,
        SPOTS.few,
        SMALLEST_LARGE,
        LAST_NIGHT
      ),
      ...hardest(
        'smallest-compact-silent',
        HARDEST_SILENT,
        SPOTS.many,
        SMALLEST_COMPACT,
        LAST_NIGHT
      ),
    ],
  },
];

/**
 * Every tile, the top of the lane and the whole page around them in every state, with sessions that are made up and a time that stands
 * still. `pnpm look` checks it in every font. It needs no hub and no sign-in, and nothing leads here.
 */
@Component({
  selector: 'mc-kitchen-sink',
  imports: [LaneNeeds, LaneOfASilentHub, MadeUpPage, Stage, Tiles],
  template: `
    <h2>Made up, to look at. None of these sessions is real.</h2>
    <div class="stages">
      <h3>The top of the lane</h3>
      <div class="lanes">
        @for (size of laneSizes; track size[0]) {
          @for (lane of lanes; track lane.name; let i = $index) {
            <mc-stage [name]="'lane-' + size[0] + '-' + i" [size]="size">
              <div class="lane">
                <div class="lane-body">
                  <mc-lane-needs [sessions]="lane.sessions" [isDemo]="true" />
                </div>
              </div>
            </mc-stage>
          }
          <mc-stage [name]="'lane-' + size[0] + '-silent'" [size]="size">
            <div class="lane">
              <div class="lane-body"><mc-lane-of-a-silent-hub /></div>
            </div>
          </mc-stage>
        }
      </div>
      @for (group of groups; track group.title) {
        <h3>{{ group.title }}</h3>
        @for (one of group.cases; track one.name) {
          <mc-stage [name]="one.name" [layout]="one.layout" [size]="one.size">
            <mc-tiles
              [sessions]="one.sessions"
              [now]="now"
              [silentSince]="one.silentSince"
            />
          </mc-stage>
        }
      }
      @for (layout of layouts; track layout) {
        <h3>The page around it: {{ layout }}</h3>
        @for (page of pages[layout]; track page.name) {
          <mc-stage
            [name]="'page-' + layout + '-' + page.name"
            [layout]="layout"
            [size]="whole[layout]"
          >
            <mc-made-up-page [page]="page" [layout]="layout" />
          </mc-stage>
        }
      }
    </div>
  `,
})
export class KitchenSink {
  protected readonly now = NOW;
  protected readonly lanes = LANES;
  /** As it is on every screen, and in the smallest window. */
  protected readonly laneSizes = [
    [80, 66],
    [64, 66],
  ] as const;
  protected readonly groups = GROUPS;
  protected readonly layouts = ['strip', 'desktop', 'ultrawide'] as const;
  protected readonly pages = PAGES;
  protected readonly whole = WHOLE;
}
