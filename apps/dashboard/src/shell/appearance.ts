import {
  computed,
  DestroyRef,
  DOCUMENT,
  effect,
  Injectable,
  inject,
  signal,
  untracked,
} from '@angular/core';
import {
  DEFAULT_FONT,
  DEFAULT_THEME,
  type FontId,
  FONTS,
  type ThemeId,
  THEMES,
} from '@m-control/tokens';
import { Hub } from '../hub/hub';
import { Fonts } from './fonts';

/** How this screen looks. `system`: as bright as the system says. */
export interface Look {
  brightness: 'system' | 'dark' | 'light';
  theme: ThemeId;
  font: FontId;
  motion: 'full' | 'reduced';
}

/** What can be chosen, in the order of the page. The first one of each needs no attribute. */
export const CHOICES: { [K in keyof Look]: readonly Look[K][] } = {
  brightness: ['system', 'dark', 'light'],
  theme: Object.keys(THEMES) as ThemeId[],
  font: Object.keys(FONTS) as FontId[],
  motion: ['full', 'reduced'],
};
const DEFAULTS: Look = {
  brightness: 'system',
  theme: DEFAULT_THEME,
  font: DEFAULT_FONT,
  motion: 'full',
};
/** The attribute of each on the root, as packages/tokens reads it. */
const ATTRIBUTES: Record<keyof Look, string> = {
  brightness: 'mode',
  theme: 'theme',
  font: 'font',
  motion: 'motion',
};

/** The entry in localStorage, an object. public/appearance.js reads it too, before the first frame. */
export const KEY = 'm-control.appearance';

/**
 * The look of this screen, which is one browser: every window of it has the same. After the start
 * only this writes the entry, the attributes of the root, and the colour for the bar of an installed app.
 *
 * A font that is chosen is shown only when all its files are there. Until then the page keeps the one that it
 * has, also in a window that hears of the choice from another one: see fonts.ts. The font of a page that is
 * loaded is brought in the same way, so what did not come at once comes when the hub answers.
 */
@Injectable({ providedIn: 'root' })
export class Appearance {
  private readonly document = inject(DOCUMENT);
  private readonly window = this.document.defaultView!;
  private readonly fonts = inject(Fonts);
  private readonly chosen = signal(DEFAULTS);
  readonly brightness = computed(() => this.chosen().brightness);
  readonly theme = computed(() => this.chosen().theme);
  /** The chosen one. The page can have another one until its files are there. */
  readonly font = computed(() => this.chosen().font);
  readonly motion = computed(() => this.chosen().motion);

  private readonly stillness = this.window.matchMedia(
    '(prefers-reduced-motion: reduce)'
  );
  private readonly isStill = signal(this.stillness.matches);
  /** The system asks for less motion. Then nothing moves, whatever is chosen. */
  readonly systemIsStill = this.isStill.asReadonly();

  /**
   * The font that is shown and of which the page has every file. None at the start: public/appearance.js has
   * set the attribute, because a page that is loaded has no older font to keep, and nobody knows yet whether
   * its files come.
   */
  private wholeFont: FontId | null = null;
  private fontOnItsWay: FontId | null = null;

  constructor() {
    const { signal } = this.stopper();
    const follow = () => this.show(lookIn(this.read()));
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
    this.stillness.addEventListener(
      'change',
      () => this.isStill.set(this.stillness.matches),
      { signal }
    );
    follow();
    // The files of a font come from the hub, so whenever that one is heard they are worth another try.
    const { heard } = inject(Hub);
    effect(() => {
      heard();
      untracked(() => void this.showFont());
    });
  }

  choose<K extends keyof Look>(what: K, is: Look[K]) {
    try {
      // The other fields stay as they are: they may be of a newer page.
      const entry = JSON.stringify({ ...this.read(), [what]: is });
      this.window.localStorage.setItem(KEY, entry);
    } catch {
      // A browser that keeps nothing has the choice until the page is loaded again.
    }
    this.show({ ...this.chosen(), [what]: is });
  }

  private get root() {
    return this.document.documentElement;
  }

  private show(look: Look) {
    this.chosen.set(look);
    this.setAttribute('brightness', look.brightness);
    this.setAttribute('theme', look.theme);
    this.setAttribute('motion', look.motion);
    this.colourTheBar();
    void this.showFont();
  }

  private async showFont(): Promise<void> {
    const font = untracked(this.font);
    if (font === this.fontOnItsWay) return;
    if (font === this.wholeFont) {
      // Whatever else was on its way is not wanted any more.
      this.fontOnItsWay = null;
      return;
    }
    this.fontOnItsWay = font;
    // A page that was just loaded shows it already, as far as it came: its first picture goes before the rest.
    if (
      this.wholeFont === null &&
      font === known('font', this.root.dataset['font'])
    )
      await this.fonts.firstTexts();
    const isThere = await this.fonts.load(font);
    if (this.fontOnItsWay !== font) return;
    this.fontOnItsWay = null;
    if (!isThere) return;
    this.wholeFont = font;
    this.setAttribute('font', font);
  }

  private setAttribute<K extends keyof Look>(what: K, is: Look[K]) {
    const { dataset } = this.root;
    if (is === DEFAULTS[what]) delete dataset[ATTRIBUTES[what]];
    else dataset[ATTRIBUTES[what]] = is;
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
    tag.content = this.window.getComputedStyle(this.root).backgroundColor;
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

/** What the page does not know is the default. It is not written back: a newer page may know it. */
function known<K extends keyof Look>(what: K, kept: unknown): Look[K] {
  return CHOICES[what].find((one) => one === kept) ?? DEFAULTS[what];
}

const lookIn = (kept: { [K in keyof Look]?: unknown }): Look => ({
  brightness: known('brightness', kept.brightness),
  theme: known('theme', kept.theme),
  font: known('font', kept.font),
  motion: known('motion', kept.motion),
});
