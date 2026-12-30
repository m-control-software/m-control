import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import headScript from '../public/appearance.js' with { loader: 'text' };
import { Appearance, KEY } from '../src/shell/appearance';
import { fakeSystem } from './page';

/** The brightness of this screen: the script in the head, and what takes over from it. */

const root = document.documentElement;
let system: EventTarget;
beforeEach(() => {
  localStorage.clear();
  delete root.dataset['mode'];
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
      appearance.choose(one);
      expect(appearance.brightness()).toBe(one);
      expect(root.dataset['mode']).toBe(mode);
      delete root.dataset['mode'];
      runHeadScript();
      expect(root.dataset['mode']).toBe(mode);
    }
  });

  it('leaves the other fields as they are', () => {
    localStorage.setItem(KEY, '{"theme":"pine","brightness":"dark"}');
    start().choose('light');
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual({
      theme: 'pine',
      brightness: 'light',
    });
  });

  it.each(['"dark"', 'x', '[1]'])('takes the place of %s', (kept) => {
    localStorage.setItem(KEY, kept);
    start().choose('dark');
    expect(JSON.parse(localStorage.getItem(KEY)!)).toMatchObject({
      brightness: 'dark',
    });
  });

  it('applies where nothing can be kept', () => {
    refuse('setItem');
    start().choose('dark');
    expect(root.dataset['mode']).toBe('dark');
  });
});

describe('another window of the browser', () => {
  it.each<[string, string | null]>([
    ['the entry', KEY],
    ['an empty storage', null],
  ])('changes this one: %s', (_what, key) => {
    const appearance = start();
    appearance.choose('light');
    if (key) localStorage.setItem(KEY, '{"brightness":"dark"}');
    else localStorage.clear();
    window.dispatchEvent(new StorageEvent('storage', { key }));
    expect(appearance.brightness()).toBe(key ? 'dark' : 'system');
    expect(root.dataset['mode']).toBe(key ? 'dark' : undefined);
  });

  it('changes nothing with another entry', () => {
    const appearance = start();
    appearance.choose('light');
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

it('the bar of an installed app has the colour of the page, also when the system changes', () => {
  const colour = () =>
    document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
      ?.content;
  root.style.background = 'rgb(1, 2, 3)';
  const appearance = start();
  expect(colour()).toBe('rgb(1, 2, 3)');
  root.style.background = 'rgb(4, 5, 6)';
  appearance.choose('dark');
  expect(colour()).toBe('rgb(4, 5, 6)');
  root.style.background = 'rgb(7, 8, 9)';
  system.dispatchEvent(new Event('change'));
  expect(colour()).toBe('rgb(7, 8, 9)');
  expect(document.querySelectorAll('meta[name="theme-color"]')).toHaveLength(1);
});
