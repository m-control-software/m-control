import {
  DestroyRef,
  DOCUMENT,
  Injectable,
  inject,
  signal,
} from '@angular/core';

/** How bright this screen is. `system`: as the system says. */
export const BRIGHTNESS = ['system', 'dark', 'light'] as const;
export type Brightness = (typeof BRIGHTNESS)[number];

/** The entry in localStorage, an object. public/appearance.js reads it too, before the first frame. */
export const KEY = 'm-control.appearance';

/**
 * The look of this screen, which is one browser: every window of it has the same. After the start
 * only this writes the entry, `data-mode`, and the colour for the bar of an installed app.
 */
@Injectable({ providedIn: 'root' })
export class Appearance {
  private readonly document = inject(DOCUMENT);
  private readonly window = this.document.defaultView!;
  private readonly current = signal<Brightness>('system');
  readonly brightness = this.current.asReadonly();

  constructor() {
    const { signal } = this.stopper();
    const follow = () => this.show(brightnessIn(this.read()));
    // From another window. Without a key, somebody has emptied the storage.
    this.window.addEventListener(
      'storage',
      ({ key }) => {
        if (key === KEY || key === null) follow();
      },
      { signal }
    );
    // A page that the back button brings back missed what happened meanwhile.
    this.window.addEventListener('pageshow', follow, { signal });
    this.window
      .matchMedia('(prefers-color-scheme: dark)')
      .addEventListener('change', () => this.colourTheBar(), { signal });
    follow();
  }

  choose(brightness: Brightness) {
    try {
      // The other fields stay: they may be of a newer page.
      const entry = JSON.stringify({ ...this.read(), brightness });
      this.window.localStorage.setItem(KEY, entry);
    } catch {
      // A browser that keeps nothing has the choice until the page is loaded again.
    }
    this.show(brightness);
  }

  private show(brightness: Brightness) {
    const { dataset } = this.document.documentElement;
    if (brightness === 'system') delete dataset['mode'];
    else dataset['mode'] = brightness;
    this.current.set(brightness);
    this.colourTheBar();
  }

  /** The browser takes a colour here and no variable, so it is the one that the page has got. */
  private colourTheBar() {
    let tag = this.document.querySelector<HTMLMetaElement>(
      'meta[name="theme-color"]'
    );
    if (!tag) {
      tag = this.document.createElement('meta');
      tag.name = 'theme-color';
      this.document.head.append(tag);
    }
    tag.content = this.window.getComputedStyle(
      this.document.documentElement
    ).backgroundColor;
  }

  private read(): object {
    try {
      const kept: unknown = JSON.parse(
        this.window.localStorage.getItem(KEY) ?? '{}'
      );
      return typeof kept === 'object' && kept !== null ? kept : {};
    } catch {
      return {};
    }
  }

  private stopper() {
    const stopper = new AbortController();
    inject(DestroyRef).onDestroy(() => stopper.abort());
    return stopper;
  }
}

const brightnessIn = (kept: { brightness?: unknown }): Brightness =>
  BRIGHTNESS.find((one) => one === kept.brightness) ?? 'system';
