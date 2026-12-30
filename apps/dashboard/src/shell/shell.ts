import { DOCUMENT } from '@angular/common';
import { Component, computed, ElementRef, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Hub } from '../hub/hub';
import { VERSION } from '../version';
import { Appearance } from './appearance';
import { isArrow, nextTo } from './arrows';
import { Clock } from './clock';
import { Icon } from './icon';
import { Logo } from './logo';
import { BOARD, isSettings, SETTINGS } from './places';
import { WindowLayout } from './window-layout';

/** The places of work, in their order. A new one is one more line here, and its route in places.ts. */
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
    '(document:keydown)': 'move($event)',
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
              [class.is-open]="under() === tab.at"
              [attr.aria-current]="place() === tab.at ? 'page' : null"
              [routerLink]="tab.at"
              ><span>{{ tab.name }}</span></a
            >
          }
        </nav>
        <a class="btn is-line" [routerLink]="settings">Settings</a>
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
              class="btn is-line is-square"
              aria-label="Settings"
              [routerLink]="settings"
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
  /** Where the page is. */
  protected readonly place = signal('');
  /** The place that the settings lie over. Its tab stays marked. */
  protected readonly under = signal(BOARD);

  constructor() {
    // From the start, for the colour of the bar of an installed app.
    inject(Appearance);
    inject(Router)
      .events.pipe(takeUntilDestroyed())
      .subscribe((event) => {
        if (!(event instanceof NavigationEnd)) return;
        this.place.set(event.urlAfterRedirects);
        if (!isSettings(event.urlAfterRedirects))
          this.under.set(event.urlAfterRedirects);
      });
  }

  /** The arrow keys move between the sessions and the controls, as docs/design/README.md says. */
  protected move(event: KeyboardEvent) {
    const { key, altKey, ctrlKey, metaKey, shiftKey } = event;
    if (!isArrow(key) || event.defaultPrevented) return;
    if (altKey || ctrlKey || metaKey || shiftKey) return;
    const { activeElement, body, documentElement } = this.document;
    if (activeElement?.matches('input, textarea, select, [contenteditable]'))
      return;
    const controls = [
      ...this.here.querySelectorAll<HTMLElement>(
        'a[href], button:not(:disabled), .tile'
      ),
    ].filter(
      (one) =>
        one !== activeElement &&
        !one.closest('[inert]') &&
        one.checkVisibility?.() !== false
    );
    let to = 0;
    if (activeElement && activeElement !== body)
      to = nextTo(
        activeElement.getBoundingClientRect(),
        controls.map((one) => one.getBoundingClientRect()),
        key
      );
    // In a window that is too small the arrows scroll the page, until a control has the focus.
    else if (
      documentElement.scrollHeight > documentElement.clientHeight ||
      documentElement.scrollWidth > documentElement.clientWidth
    )
      return;
    if (!controls[to]) return;
    event.preventDefault();
    controls[to].focus();
  }
}
