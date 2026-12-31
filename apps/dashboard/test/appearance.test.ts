import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FONTS, THEMES } from '@m-control/tokens';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import headScript from '../public/appearance.js' with { loader: 'text' };
import { Hub } from '../src/hub/hub';
import { Appearance, KEY, type Look } from '../src/shell/appearance';
import { Fonts } from '../src/shell/fonts';
import { fakeSystem } from './page';

/** The look of this screen: the script in the head, and what takes over from it. */

const root = document.documentElement;
const ATTRIBUTES = ['mode', 'theme', 'font', 'motion'] as const;
const forget = () => {
  for (const one of ATTRIBUTES) delete root.dataset[one];
};
/** What the root says, without what it does not say. */
const shown = () =>
  Object.fromEntries(
    ATTRIBUTES.filter((one) => one in root.dataset).map((one) => [
      one,
      root.dataset[one],
    ])
  );
const keep = (kept: object) => localStorage.setItem(KEY, JSON.stringify(kept));
const kept = () => JSON.parse(localStorage.getItem(KEY)!) as object;

/** When the first texts of a page that was just loaded are drawn. */
let drawn: Promise<void>;
/** How each question for a font is answered: at once, or when the test says so. */
let answer: (font: string) => boolean | Promise<boolean>;
let asked: string[];
const heard = signal<number | null>(null);

let system: ReturnType<typeof fakeSystem>;
beforeEach(() => {
  drawn = Promise.resolve();
  answer = () => true;
  asked = [];
  heard.set(null);
  TestBed.configureTestingModule({
    providers: [
      { provide: Hub, useValue: { heard } },
      {
        provide: Fonts,
        useValue: {
          firstTexts: () => drawn,
          load: async (font: string) => {
            asked.push(font);
            return answer(font);
          },
        },
      },
    ],
  });
  localStorage.clear();
  forget();
  document.querySelector('meta[name="theme-color"]')?.remove();
  system = fakeSystem();
});
afterEach(() => {
  root.removeAttribute('style');
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** As the browser runs it, before the page is there. */
const runHeadScript = () => new Function(headScript)();
const start = () => TestBed.inject(Appearance);
const refuse = (name: 'getItem' | 'setItem') =>
  vi.spyOn(Storage.prototype, name).mockImplementation(() => {
    throw new DOMException('denied', 'SecurityError');
  });

describe('what is kept, for the script in the head and for the page', () => {
  it.each<[string | null, string | undefined]>([
    ['{"brightness":"dark"}', 'dark'],
    ['{"brightness":"light"}', 'light'],
    ['{"brightness":"light","theme":"pine"}', 'light'],
    ['{"brightness":"system"}', undefined],
    [null, undefined],
    ['', undefined],
    ['x', undefined],
    ['null', undefined],
    ['5', undefined],
    ['"dark"', undefined],
    ['["dark"]', undefined],
    ['{}', undefined],
    ['{"brightness":5}', undefined],
    ['{"brightness":"DARK"}', undefined],
    ['{"brightness":"toString"}', undefined],
  ])('%s: %s', (kept, mode) => {
    if (kept !== null) localStorage.setItem(KEY, kept);
    runHeadScript();
    expect(root.dataset['mode']).toBe(mode);
    delete root.dataset['mode'];
    expect(start().brightness()).toBe(mode ?? 'system');
    expect(root.dataset['mode']).toBe(mode);
  });

  it('is nothing where the storage is turned off', () => {
    refuse('getItem');
    runHeadScript();
    expect(root.dataset['mode']).toBeUndefined();
    expect(start().brightness()).toBe('system');
  });
});

describe('a choice', () => {
  it('applies at once, and the script in the head finds it', () => {
    const appearance = start();
    for (const one of ['dark', 'light', 'system'] as const) {
      const mode = one === 'system' ? undefined : one;
      appearance.choose('brightness', one);
      expect(appearance.brightness()).toBe(one);
      expect(root.dataset['mode']).toBe(mode);
      delete root.dataset['mode'];
      runHeadScript();
      expect(root.dataset['mode']).toBe(mode);
    }
  });

  it('leaves the other fields as they are', () => {
    localStorage.setItem(KEY, '{"theme":"pine","brightness":"dark"}');
    start().choose('brightness', 'light');
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual({
      theme: 'pine',
      brightness: 'light',
    });
  });

  it.each(['"dark"', 'x', '[1]'])('takes the place of %s', (kept) => {
    localStorage.setItem(KEY, kept);
    start().choose('brightness', 'dark');
    expect(JSON.parse(localStorage.getItem(KEY)!)).toMatchObject({
      brightness: 'dark',
    });
  });

  it('applies where nothing can be kept', () => {
    refuse('setItem');
    start().choose('brightness', 'dark');
    expect(root.dataset['mode']).toBe('dark');
  });
});

describe('another window of the browser', () => {
  it.each<[string, string | null]>([
    ['the entry', KEY],
    ['an empty storage', null],
  ])('changes this one: %s', (_what, key) => {
    const appearance = start();
    appearance.choose('brightness', 'light');
    if (key) localStorage.setItem(KEY, '{"brightness":"dark"}');
    else localStorage.clear();
    window.dispatchEvent(new StorageEvent('storage', { key }));
    expect(appearance.brightness()).toBe(key ? 'dark' : 'system');
    expect(root.dataset['mode']).toBe(key ? 'dark' : undefined);
  });

  it('changes nothing with another entry', () => {
    const appearance = start();
    appearance.choose('brightness', 'light');
    localStorage.clear();
    const other = { key: 'm-control.credential' };
    window.dispatchEvent(new StorageEvent('storage', other));
    expect(appearance.brightness()).toBe('light');
  });

  it('has changed it while the page was away', () => {
    const appearance = start();
    localStorage.setItem(KEY, '{"brightness":"dark"}');
    window.dispatchEvent(new Event('pageshow'));
    expect(appearance.brightness()).toBe('dark');
  });
});

const DEFAULTS: Look = {
  brightness: 'system',
  theme: 'panel',
  font: 'barlow',
  motion: 'full',
};
const lookOf = (appearance: Appearance): Look => ({
  brightness: appearance.brightness(),
  theme: appearance.theme(),
  font: appearance.font(),
  motion: appearance.motion(),
});
/** After everything that waits for a font. */
const settle = async () => {
  TestBed.tick();
  await new Promise((resolve) => setTimeout(resolve));
};

describe('theme, font and motion', () => {
  it.each<[object, object, Partial<Look>]>([
    [{ theme: 'pine' }, { theme: 'pine' }, { theme: 'pine' }],
    [{ font: 'inter' }, { font: 'inter' }, { font: 'inter' }],
    [{ motion: 'reduced' }, { motion: 'reduced' }, { motion: 'reduced' }],
    [{ motion: 'full' }, {}, {}],
    // Of a newer page, or of nobody.
    [{ theme: 'neon', font: 'papyrus', motion: 'wild' }, {}, {}],
    [{ theme: 'toString', font: 'constructor' }, {}, {}],
    [{ theme: 5, font: null, motion: ['reduced'] }, {}, {}],
    [
      { brightness: 'dark', theme: 'neon', font: 'iosevka' },
      { mode: 'dark', font: 'iosevka' },
      { brightness: 'dark', font: 'iosevka' },
    ],
  ])('%j shows %j, and stays as it is', (entry, attributes, look) => {
    keep(entry);
    runHeadScript();
    expect(shown()).toEqual(attributes);
    const appearance = start();
    expect(lookOf(appearance)).toEqual({ ...DEFAULTS, ...look });
    expect(shown()).toEqual(attributes);
    expect(kept()).toEqual(entry);
  });

  it('has every theme and every font of the design in the script of the head', () => {
    for (const theme of Object.keys(THEMES))
      for (const font of Object.keys(FONTS)) {
        forget();
        keep({ theme, font });
        runHeadScript();
        // The first of each is what a page without the attribute has.
        expect({ theme: 'panel', font: 'barlow', ...shown() }).toEqual({
          theme,
          font,
        });
      }
  });

  it('apply at once, are kept, and leave the fields of a newer page', async () => {
    keep({ theme: 'neon', sound: 'loud' });
    const appearance = start();
    appearance.choose('theme', 'plum');
    expect(shown()).toEqual({ theme: 'plum' });
    appearance.choose('motion', 'reduced');
    appearance.choose('font', 'sofia');
    await settle();
    expect(shown()).toEqual({
      theme: 'plum',
      motion: 'reduced',
      font: 'sofia',
    });
    expect(kept()).toEqual({
      theme: 'plum',
      motion: 'reduced',
      font: 'sofia',
      sound: 'loud',
    });
    appearance.choose('theme', 'panel');
    appearance.choose('motion', 'full');
    appearance.choose('font', 'barlow');
    await settle();
    expect(shown()).toEqual({});
    expect(lookOf(appearance)).toEqual(DEFAULTS);
  });

  it('come from another window too', async () => {
    const appearance = start();
    keep({ theme: 'harbour', font: 'atkinson', motion: 'reduced' });
    window.dispatchEvent(new StorageEvent('storage', { key: KEY }));
    await settle();
    expect(shown()).toEqual({
      theme: 'harbour',
      font: 'atkinson',
      motion: 'reduced',
    });
    expect(appearance.theme()).toBe('harbour');
  });

  it('are chosen where nothing can be kept', async () => {
    refuse('setItem');
    const appearance = start();
    appearance.choose('theme', 'signal');
    appearance.choose('font', 'inter');
    appearance.choose('brightness', 'light');
    await settle();
    expect(shown()).toEqual({ theme: 'signal', font: 'inter', mode: 'light' });
  });
});

describe('a font whose files are not there', () => {
  /** The files come when the test says so. */
  function holdFiles() {
    const waiting: Record<string, (isThere: boolean) => void> = {};
    answer = (font) =>
      new Promise((resolve) => {
        waiting[font] = resolve;
      });
    return async (font: string, isThere: boolean) => {
      waiting[font](isThere);
      await settle();
    };
  }

  it.each(['chosen here', 'chosen in another window'])(
    'is not shown before they are: %s',
    async (where) => {
      const files = holdFiles();
      const appearance = start();
      if (where === 'chosen here') appearance.choose('font', 'inter');
      else {
        keep({ font: 'inter' });
        window.dispatchEvent(new StorageEvent('storage', { key: KEY }));
      }
      await settle();
      expect(appearance.font()).toBe('inter');
      expect(kept()).toEqual({ font: 'inter' });
      expect(shown()).toEqual({});
      await files('inter', true);
      expect(shown()).toEqual({ font: 'inter' });
    }
  );

  it('is asked for again when the hub is heard, until it is there', async () => {
    const appearance = start();
    await settle();
    asked = [];
    answer = () => false;
    appearance.choose('font', 'inter');
    await settle();
    expect(shown()).toEqual({});
    heard.set(1);
    await settle();
    expect(shown()).toEqual({});
    expect(asked).toEqual(['inter', 'inter']);
    answer = () => true;
    heard.set(2);
    await settle();
    expect(shown()).toEqual({ font: 'inter' });
    heard.set(3);
    await settle();
    expect(asked).toHaveLength(3);
  });

  it('is asked for again when the page is shown again', async () => {
    answer = () => false;
    start().choose('font', 'inter');
    await settle();
    answer = () => true;
    window.dispatchEvent(new Event('pageshow'));
    await settle();
    expect(shown()).toEqual({ font: 'inter' });
  });

  it('is not shown after another choice, in whatever order they come', async () => {
    const files = holdFiles();
    const appearance = start();
    appearance.choose('font', 'inter');
    appearance.choose('font', 'sofia');
    await files('sofia', true);
    expect(shown()).toEqual({ font: 'sofia' });
    await files('inter', true);
    expect(shown()).toEqual({ font: 'sofia' });
    appearance.choose('font', 'atkinson');
    appearance.choose('font', 'sofia');
    await files('atkinson', true);
    expect(shown()).toEqual({ font: 'sofia' });
  });

  it.each([
    ['barlow', {}],
    ['inter', { font: 'inter' }],
  ])(
    'is brought for a page that is loaded with it: %s',
    async (font, attributes) => {
      answer = () => false;
      if (font !== 'barlow') keep({ font });
      runHeadScript();
      start();
      await settle();
      // It has no older one to keep, so the attribute is there from the start.
      expect(shown()).toEqual(attributes);
      expect(asked).toEqual([font]);
      answer = () => true;
      heard.set(1);
      await settle();
      heard.set(2);
      await settle();
      expect(asked).toEqual([font, font]);
      expect(shown()).toEqual(attributes);
    }
  );
});

it('brings the rest of a font after the first picture of the page, and a choice does not wait for that', async () => {
  let draw = () => {};
  drawn = new Promise((resolve) => (draw = resolve));
  const appearance = start();
  await settle();
  expect(asked).toEqual([]);
  appearance.choose('font', 'system');
  await settle();
  expect(asked).toEqual(['system']);
  expect(shown()).toEqual({ font: 'system' });
  draw();
  await settle();
  expect(shown()).toEqual({ font: 'system' });
});

it('knows whether the system asks for less motion, and hears when that changes', () => {
  const appearance = start();
  expect(appearance.systemIsStill()).toBe(false);
  system.matches = true;
  system.dispatchEvent(new Event('change'));
  expect(appearance.systemIsStill()).toBe(true);
});

it('the bar of an installed app has the colour of the page, also when the system changes', () => {
  const colour = () =>
    document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
      ?.content;
  root.style.background = 'rgb(1, 2, 3)';
  const appearance = start();
  expect(colour()).toBe('rgb(1, 2, 3)');
  root.style.background = 'rgb(4, 5, 6)';
  appearance.choose('brightness', 'dark');
  expect(colour()).toBe('rgb(4, 5, 6)');
  root.style.background = 'rgb(7, 8, 9)';
  system.dispatchEvent(new Event('change'));
  expect(colour()).toBe('rgb(7, 8, 9)');
  expect(document.querySelectorAll('meta[name="theme-color"]')).toHaveLength(1);
});
