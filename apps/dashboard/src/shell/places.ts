import { computed, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';

/** The addresses of the places, after `#`. The routes are in routes.ts. */
export const BOARD = '/';
export const ALERTS = '/settings/alerts';
export const APPEARANCE = '/settings/appearance';
export const KEYBOARD = '/settings/keyboard';
export const ABOUT = '/settings/about';
/** Where "Settings" leads: its first section. */
export const SETTINGS = ALERTS;

export const isSettings = (place: string) =>
  /^\/settings(?![^/?#])/.test(place);

/** Where the page is, and what the settings lie over. */
@Injectable({ providedIn: 'root' })
export class Places {
  private readonly place = signal('');
  private readonly below = signal(BOARD);
  /** Empty until the router knows it. */
  readonly now = this.place.asReadonly();
  /** The place that was shown before the settings, and that they lead back to. */
  readonly under = this.below.asReadonly();
  readonly inSettings = computed(() => isSettings(this.place()));

  constructor() {
    inject(Router)
      .events.pipe(takeUntilDestroyed())
      .subscribe((event) => {
        if (!(event instanceof NavigationEnd)) return;
        this.place.set(event.urlAfterRedirects);
        if (!this.inSettings()) this.below.set(event.urlAfterRedirects);
      });
  }
}
