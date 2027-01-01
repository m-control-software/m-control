import {
  ApplicationRef,
  Component,
  DestroyRef,
  ElementRef,
  EnvironmentInjector,
  Injector,
  type OnInit,
  type Type,
  afterNextRender,
  createComponent,
  inject,
  input,
  reflectComponentType,
  signal,
} from '@angular/core';
import type { AgentSession, Notice } from '@m-control/contracts';
import type { LayoutId } from '@m-control/tokens';
import { App } from '../app';
import { Hub, type HubState } from '../hub/hub';
import { NoticesView } from '../hub/notices';
import { Now } from '../now';
import { Board } from '../shell/board';
import { NoSuchPlace } from '../shell/no-such-place';
import { ABOUT, BOARD, KEYBOARD, Places, SETTINGS } from '../shell/places';
import { AboutPage } from '../shell/settings/about-page';
import { AppearancePage } from '../shell/settings/appearance-page';
import { KeyboardPage } from '../shell/settings/keyboard-page';
import { Settings } from '../shell/settings/settings';
import { WindowLayout } from '../shell/window-layout';
import { LAST_NIGHT, NOW, ONE } from './sessions';

/** Whole pages for the kitchen sink: the page as it is, with a hub, a time and a window that are made up. */

/** What the hub is, where the page is, and what is open on it. */
export interface PageCase {
  name: string;
  state: HubState;
  /** The components of the place, each inside of the one before. None: a notice lies over it. */
  place: readonly Type<unknown>[];
  at?: string;
  sessions?: readonly AgentSession[];
  notices?: Notice['kind'][];
  isOpen?: boolean;
}

const LIVE: HubState = {
  is: 'live',
  since: new Date(LAST_NIGHT).toISOString(),
  device: '3f9a1c2e-0c1e-4f7a-8a55-1f2e3d4c5b6a',
};
/** Everything that keeps the page from its hub, the longest first. */
const OUTSIDE: HubState[] = [
  { is: 'not-signed-in', wasBefore: true },
  { is: 'not-signed-in', wasBefore: false },
  { is: 'code-refused' },
  { is: 'sign-in-failed' },
  { is: 'not-allowed' },
  { is: 'full' },
  { is: 'unfit' },
];
const NOTICES: Notice['kind'][] = [
  'store-replaced',
  'devices-lost',
  'devices-not-opened',
];

/** These differ in every layout. */
const EVERYWHERE: PageCase[] = [
  { name: 'no-session', state: LIVE, place: [Board], notices: NOTICES },
  { name: 'signed-out', state: OUTSIDE[0], place: [Board] },
  ...[
    { at: SETTINGS, page: AppearancePage },
    { at: KEYBOARD, page: KeyboardPage },
    { at: ABOUT, page: AboutPage },
  ].map(({ at, page }) => ({
    name: at.slice(1).replace('/', '-'),
    state: LIVE,
    place: [Settings, page],
    at,
    sessions: ONE,
  })),
  { name: 'notices', state: LIVE, place: [], notices: NOTICES, isOpen: true },
];
export const PAGES: Record<LayoutId, PageCase[]> = {
  strip: [
    ...EVERYWHERE,
    ...NOTICES.map((kind) => ({
      name: `row-${kind}`,
      state: LIVE,
      place: [Board],
      notices: [kind],
    })),
    ...OUTSIDE.slice(1).map((state, i) => ({
      name: `outside-${i + 2}`,
      state,
      place: [Board],
    })),
    { name: 'silent', state: { is: 'silent' }, place: [Board] },
    { name: 'nowhere', state: LIVE, place: [NoSuchPlace], at: '/nowhere' },
  ],
  desktop: EVERYWHERE,
  ultrawide: EVERYWHERE,
};

/**
 * One of them. Nobody can use it: it is `inert`, or its controls would change the settings of this browser, and
 * an opened notice would take the focus.
 */
@Component({ selector: 'mc-made-up-page', host: { inert: '' }, template: '' })
export class MadeUpPage implements OnInit {
  readonly page = input.required<PageCase>();
  readonly layout = input.required<LayoutId>();

  private readonly here =
    inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly app = inject(ApplicationRef);
  private readonly injector = inject(Injector);
  private readonly environmentInjector = inject(EnvironmentInjector);
  private readonly destroyed = inject(DestroyRef);

  ngOnInit(): void {
    const { state, at = BOARD, sessions = [], notices, isOpen } = this.page();
    const elementInjector = Injector.create({
      parent: this.injector,
      providers: [
        {
          provide: Hub,
          useValue: {
            state: signal(state),
            heard: signal(LAST_NIGHT),
            sessions: signal(sessions),
            devices: signal(Array(12)),
            isDemo: signal(true),
            isOld: signal(state.is !== 'live'),
            notices: signal(notices ?? []),
            close: () => undefined,
          },
        },
        { provide: Now, useValue: { now: signal(NOW) } },
        {
          provide: WindowLayout,
          useValue: {
            current: signal({ id: this.layout(), stacked: false }),
          },
        },
        {
          provide: Places,
          useValue: {
            now: signal(at),
            // Esc would lead there from the settings.
            under: signal('/kitchen-sink'),
            inSettings: signal(at !== BOARD),
          },
        },
        { provide: NoticesView },
      ],
    });
    if (isOpen) elementInjector.get(NoticesView).open();
    const put = (component: Type<unknown>, into: Element) => {
      // The styles go by its name.
      const { selector } = reflectComponentType(component)!;
      const hostElement = document.createElement(selector);
      into.append(hostElement);
      const made = createComponent(component, {
        hostElement,
        elementInjector,
        environmentInjector: this.environmentInjector,
      });
      this.app.attachView(made.hostView);
      this.destroyed.onDestroy(() => made.destroy());
      return hostElement;
    };
    put(App, this.here);
    // Where the router puts them.
    afterNextRender(
      () =>
        this.page().place.reduce<Element>(
          (into, component) => put(component, into),
          this.here.querySelector('.under')!
        ),
      { injector: this.injector }
    );
  }
}
