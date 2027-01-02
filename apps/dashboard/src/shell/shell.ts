import { DOCUMENT } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  viewChild,
} from '@angular/core';
import { NavigationStart, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Hub } from '../hub/hub';
import { NoticesView } from '../hub/notices';
import { OpenSession } from '../session/open-session';
import { VERSION } from '../version';
import { Appearance } from './appearance';
import { canScroll, isArrow, nextTo } from './arrows';
import { Clock } from './clock';
import { Icon } from './icon';
import { Logo } from './logo';
import { BOARD, isSettings, KEYBOARD, Places, SETTINGS } from './places';
import { WindowLayout } from './window-layout';

/** The places of work, in their order. A new one is one more line here, and its route in routes.ts. */
const TABS = [{ name: 'Agents', at: BOARD }];

/**
 * The frame of the page: the lane, and the bar or the foot of the lane. It has the places for the
 * rest, and an empty one takes no room:
 *
 *   lane-top    the first thing in the lane
 *   lane-list   below it
 *   lane-calm   what the lane says when there is nothing to list
 *   over-board  over the board and the settings, and never over the lane
 *
 * Everything else is the place of the board.
 */
@Component({
  selector: 'mc-shell',
  imports: [Clock, Icon, Logo, RouterLink],
  host: {
    '[class.has-bar]': '!isStrip()',
    '[class.is-stacked]': 'layout().stacked',
    '[class.is-demo]': 'isDemo()',
    '[class.is-filled]': 'isFilled()',
    '(document:keydown)': 'press($event)',
  },
  template: `
    @if (!isStrip()) {
      <header class="bar">
        <div class="brand">
          <h1><mc-logo kind="full" /></h1>
          <span class="names">
            <span class="names">
              <span class="version">{{ version }}</span>
              @if (isDemo()) {
                <span class="demo-label">DEMO</span>
              }
            </span>
          </span>
        </div>
        <nav class="tabs" aria-label="Places">
          @for (tab of tabs; track tab.at) {
            <a
              class="tab"
              [class.is-open]="places.under() === tab.at"
              [attr.aria-current]="places.now() === tab.at ? 'page' : null"
              [routerLink]="tab.at"
              ><span>{{ tab.name }}</span></a
            >
          }
        </nav>
        <a
          #toSettings
          class="btn is-line"
          [routerLink]="settings"
          [replaceUrl]="places.inSettings()"
          >Settings</a
        >
        <mc-clock />
      </header>
    }
    <aside class="lane" aria-label="What needs you">
      <div class="lane-body">
        <ng-content select="[lane-top]" />
        <ng-content select="[lane-list]" />
        <ng-content select="[lane-calm]" />
      </div>
      @if (isStrip()) {
        <div class="lane-foot">
          <div class="brand">
            <h1><mc-logo kind="mark" /></h1>
            <span class="names">
              <span class="version">{{ version }}</span>
              @if (isDemo()) {
                <span class="demo-label">DEMO</span>
              }
            </span>
          </div>
          <div class="lane-end">
            <mc-clock />
            <a
              #toSettings
              class="btn is-line is-square"
              aria-label="Settings"
              [routerLink]="settings"
              [replaceUrl]="places.inSettings()"
              ><svg mcIcon="settings"></svg
            ></a>
          </div>
        </div>
      }
    </aside>
    <main class="place">
      <ng-content />
      <ng-content select="[over-board]" />
    </main>
  `,
})
export class Shell {
  private readonly document = inject(DOCUMENT);
  private readonly here =
    inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly version = inject(VERSION);
  /** In every layout, and with everything that can be on the page: nobody takes a demo for the real thing. */
  protected readonly isDemo = inject(Hub).isDemo;
  protected readonly layout = inject(WindowLayout).current;
  protected readonly isStrip = computed(() => this.layout().id === 'strip');
  protected readonly tabs = TABS;
  protected readonly settings = SETTINGS;
  protected readonly places = inject(Places);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  /** A notice lies over the place, and has the focus. */
  private readonly isCovered = inject(NoticesView).isOpen;
  /** A session covers the lane too, and says itself who waits. */
  protected readonly isFilled = inject(OpenSession).isWhole;
  private readonly toSettings =
    viewChild.required<ElementRef<HTMLElement>>('toSettings');

  constructor() {
    // From the start, for the colour of the bar of an installed app.
    inject(Appearance);
    this.followPlaces();
    this.followLayout();
  }

  /**
   * The focus goes with the settings: into them to the section that is open, and out of them to the way
   * back in. Without that it would be nobody's when the control that had it goes. A tab that somebody
   * pressed keeps it.
   */
  private followPlaces() {
    let isByBrowser = false;
    this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      // The back button, or another address: no control of the page has done it.
      if (event instanceof NavigationStart)
        isByBrowser = event.navigationTrigger !== 'imperative';
    });
    let before = '';
    effect(() => {
      const now = this.places.now();
      const wasInSettings = isSettings(before);
      // Nobody asked for the focus when the page was loaded.
      const isFirst = before === '';
      before = now;
      if (isFirst || !(wasInSettings || isSettings(now))) return;
      const isGone = () => {
        const { activeElement, body } = this.document;
        return !activeElement || activeElement === body;
      };
      afterNextRender(
        () => {
          if (this.isCovered()) return;
          if (isSettings(now))
            this.here
              .querySelector<HTMLElement>('.sections [aria-current]')
              ?.focus();
          else if (isByBrowser || isGone())
            this.toSettings().nativeElement.focus();
        },
        { injector: this.injector }
      );
    });
  }

  /**
   * The bar and the foot of the lane take each other's place. A control of theirs that has the focus gives it to
   * "Settings", which both have.
   */
  private followLayout() {
    // This runs before the other one is drawn.
    effect(() => {
      this.isStrip();
      const { activeElement } = this.document;
      if (!activeElement?.closest('.bar, .lane-foot')) return;
      afterNextRender(
        () => {
          if (!activeElement.isConnected)
            this.toSettings().nativeElement.focus();
        },
        { injector: this.injector }
      );
    });
  }

  protected press(event: KeyboardEvent) {
    const { key, altKey, ctrlKey, metaKey, shiftKey } = event;
    if (event.defaultPrevented || altKey || ctrlKey || metaKey) return;
    if (
      this.document.activeElement?.matches(
        'input, textarea, select, [contenteditable]'
      )
    )
      return;
    if (key === '?') this.showKeys(event);
    else if (isArrow(key) && !shiftKey) this.move(event);
  }

  /** Not under a notice: the place would change where nobody sees it. Nor from a page of the kitchen sink. */
  private showKeys(event: KeyboardEvent) {
    if (this.isCovered() || this.here.closest('[inert]')) return;
    event.preventDefault();
    void this.router.navigateByUrl(KEYBOARD, {
      replaceUrl: this.places.inSettings(),
    });
  }

  /**
   * The arrow keys move between the sessions and the controls, as docs/design/README.md says. In the page of
   * a section, up and down first go to its own controls, and scroll it when there is none: what is above the
   * first one and below the last one has to be reached too. One without any control is a stop itself when it
   * scrolls, and then up and down only scroll it. From the list of the sections, right leads into the page, whatever
   * is nearer, and up and down go through the list first: one that is scrolled away lies behind "Close". An open
   * notice keeps the focus: only its own controls get it.
   */
  private move(event: KeyboardEvent) {
    const { key } = event;
    const { activeElement, body, documentElement } = this.document;
    const isShown = (one: HTMLElement) =>
      !one.closest('[inert]') && one.checkVisibility?.() !== false;
    const notice = this.isCovered()
      ? this.here.querySelector('[role=dialog]')
      : null;
    const controls = [
      ...(notice ?? this.here).querySelectorAll<HTMLElement>(
        'a[href], button:not(:disabled), .tile, .session-scroll'
      ),
      ...[...this.here.querySelectorAll<HTMLElement>('.page')].filter(
        (page) =>
          !page.querySelector('button, a[href]') &&
          page.scrollHeight > page.clientHeight
      ),
    ].filter((one) => one !== activeElement && isShown(one));
    const from = activeElement === body ? null : activeElement;
    const next = (among: HTMLElement[]) =>
      from
        ? among[
            nextTo(
              from.getBoundingClientRect(),
              among.map((one) => one.getBoundingClientRect()),
              key
            )
          ]
        : among[0];
    // In a window that is too small the arrows scroll the page, until a control has the focus.
    if (
      !from &&
      (documentElement.scrollHeight > documentElement.clientHeight ||
        documentElement.scrollWidth > documentElement.clientWidth)
    )
      return;
    let to: HTMLElement | undefined;
    const part = from?.closest('.page, .sections-list');
    if (part && (key === 'ArrowUp' || key === 'ArrowDown')) {
      to = next(controls.filter((one) => part.contains(one)));
      // The browser scrolls it.
      if (!to && (from === part || canScroll(part, key))) return;
    }
    if (key === 'ArrowRight' && from?.closest('.sections'))
      to = next(controls.filter((one) => one.closest('.page')));
    to ??= next(controls);
    if (!to) return;
    event.preventDefault();
    to.focus();
  }
}
