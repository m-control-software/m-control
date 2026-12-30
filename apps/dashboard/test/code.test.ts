import type { Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { onLaterCode, takeCode } from '../src/hub/code';
import { openPage } from './page';

/** The code after `#`, which `mctl hub open` puts there. */

const at = (address: string) => history.replaceState(null, '', address);

beforeEach(() => at('/'));

describe('takeCode', () => {
  it('gives the code, and leaves an address without it', () => {
    const before = history.length;
    at('/#code=a_B-9');
    expect(takeCode(window)).toBe('a_B-9');
    expect(location.hash).toBe('');
    expect(location.href).not.toContain('#');
    // No step back leads to it.
    expect(history.length).toBe(before);
    expect(takeCode(window)).toBeNull();
  });

  it.each(['/', '/#', '/?code=x', '/#/settings', '/#encode=x'])(
    'finds none in %s, and leaves it as it is',
    (address) => {
      at(address);
      const { href } = location;
      expect(takeCode(window)).toBeNull();
      expect(location.href).toBe(href);
    }
  );

  it.each(['#code=', '#code=%zz', '#code=a&b'])(
    'takes away what looks like one: %s',
    (hash) => {
      at(`/${hash}`);
      takeCode(window);
      expect(location.hash).toBe('');
    }
  );
});

/** With the router of the page: it reads the address too, and this has to be faster. */
describe('a code that comes into an open page', () => {
  let codes: string[];
  let router: Router | undefined;
  let stop: () => void;
  beforeEach(() => {
    codes = [];
    router = undefined;
    // As in main.ts: before the application starts.
    stop = onLaterCode(
      window,
      () => (router?.navigated ? `#${router.url}` : ''),
      (code) => codes.push(code)
    );
  });
  afterEach(() => {
    stop();
    vi.unstubAllGlobals();
  });

  /** As when somebody types the address, or a link leads there. */
  const goTo = async (hash: string) => {
    location.hash = hash;
    // jsdom tells it a little later, and the router starts later again.
    await new Promise((resolve) => setTimeout(resolve, 30));
  };

  it('is taken, and the page stays where it is', async () => {
    const { page, click, settle, ...opened } = await openPage();
    router = opened.router;
    // By a tap, which no listener for the address hears.
    await click('.bar .btn');
    const before = history.length;
    for (const code of ['one', 'two']) {
      await goTo(`#code=${code}`);
      await settle();
      expect(location.hash).toBe('#/settings/appearance');
      expect(page.querySelector('mc-settings')).not.toBeNull();
    }
    expect(codes).toEqual(['one', 'two']);
    expect(history.length).toBe(before + 2);
    // No step back shows it.
    for (let i = 0; i < 3; i++) {
      history.back();
      await new Promise((resolve) => setTimeout(resolve, 30));
      expect(location.href).not.toContain('code');
    }
    await settle();
    expect(page.querySelector('mc-board')).not.toBeNull();
    expect(codes).toHaveLength(2);
  });

  it('is taken before the router has started', async () => {
    await goTo('#code=early');
    expect(codes).toEqual(['early']);
    expect(location.hash).toBe('');
  });

  it('is not taken for one when it is a place', async () => {
    ({ router } = await openPage());
    await goTo('#/settings');
    await goTo('#code=');
    expect(codes).toEqual([]);
    expect(location.hash).toBe('#/settings/appearance');
  });
});
