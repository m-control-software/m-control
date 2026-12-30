import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openPage } from './page';

/** The places after `#`, and the ways between them. */

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

const back = async () => {
  const moved = new Promise((resolve) =>
    window.addEventListener('popstate', resolve, { once: true })
  );
  history.back();
  await moved;
  // The router starts a little later.
  await new Promise((resolve) => setTimeout(resolve, 20));
};

describe('a place', () => {
  it.each([
    ['/#/', 'mc-board'],
    ['/', 'mc-board'],
    ['/#/settings', 'mc-settings'],
    ['/#/settings/appearance', 'mc-settings'],
    ['/#/settings/alerts', 'mc-no-such-place'],
    ['/#/agents', 'mc-no-such-place'],
    ['/#/settingsx', 'mc-no-such-place'],
    ['/#board', 'mc-no-such-place'],
  ])('%s is %s', async (at, place) => {
    const { page } = await openPage({ at });
    const main = page.querySelector('main')!;
    const places = [...main.children].map((one) => one.localName);
    expect(places.filter((name) => name !== 'router-outlet')).toEqual([place]);
  });

  it('that does not exist says so, and one tap leads to the board', async () => {
    const { page, textOf, click } = await openPage({ at: '/#/nowhere' });
    expect(textOf('main h2')).toBe('No such place');
    expect(page.querySelector('.tab.is-open')).toBeNull();
    await click('main .btn');
    expect(page.querySelector('mc-board')).not.toBeNull();
    expect(location.hash).toBe('#/');
  });

  it('is left with the back button', async () => {
    const { page, click, settle } = await openPage();
    await click('.bar .btn');
    expect(location.hash).toBe('#/settings/appearance');
    expect(page.querySelector('mc-settings')).not.toBeNull();
    await back();
    await settle();
    expect(page.querySelector('mc-board')).not.toBeNull();
  });
});

describe('the tab', () => {
  const tabOf = (page: HTMLElement) => {
    const tab = page.querySelector('.tab')!;
    return [
      tab.classList.contains('is-open'),
      tab.getAttribute('aria-current'),
    ];
  };

  it('is marked under the settings too, and says only what is true', async () => {
    const { page, click } = await openPage();
    expect(tabOf(page)).toEqual([true, 'page']);
    await click('.bar .btn');
    expect(tabOf(page)).toEqual([true, null]);
    await click('.tab');
    expect(tabOf(page)).toEqual([true, 'page']);
    expect(page.querySelector('mc-board')).not.toBeNull();
  });

  it('is marked when the page was opened at the settings', async () => {
    const { page } = await openPage({ at: '/#/settings' });
    expect(tabOf(page)).toEqual([true, null]);
  });
});

describe('the settings', () => {
  const checked = (page: HTMLElement) =>
    [...page.querySelectorAll('[role=radio][aria-checked=true]')].map((one) =>
      one.textContent.trim()
    );

  it('change the brightness at once, without a hub', async () => {
    const { page, click } = await openPage({
      at: '/#/settings',
      state: { is: 'no-answer' },
    });
    expect(checked(page)).toEqual(['System']);
    await click('[role=radio]:nth-of-type(2)');
    expect(checked(page)).toEqual(['Dark']);
    expect(document.documentElement.dataset['mode']).toBe('dark');
    await click('[role=radio]:nth-of-type(1)');
    expect(document.documentElement.dataset['mode']).toBeUndefined();
  });

  it('are closed with their button and with Esc', async () => {
    const { page, click, press } = await openPage({ at: '/#/settings' });
    await click('.sections .btn');
    expect(page.querySelector('mc-board')).not.toBeNull();
    await click('.bar .btn');
    await press('Escape');
    expect(page.querySelector('mc-board')).not.toBeNull();
  });

  it('stay when something over them takes Esc', async () => {
    const { page, press } = await openPage({ at: '/#/settings' });
    page
      .querySelector('main')!
      .addEventListener('keydown', (event) => event.preventDefault());
    page.querySelector<HTMLElement>('[role=radio]')!.focus();
    await press('Escape');
    expect(page.querySelector('mc-settings')).not.toBeNull();
  });
});

describe('the arrow keys', () => {
  it('move from one control to the next, and leave the rest to the browser', async () => {
    const { page, press } = await openPage({ at: '/#/settings' });
    // jsdom lays nothing out.
    const controls = [...page.querySelectorAll<HTMLElement>('a, button')];
    for (const [i, one] of controls.entries())
      one.getBoundingClientRect = () => new DOMRect(i * 100, 0, 50, 50);
    expect((await press('ArrowRight')).defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(controls[0]);
    await press('ArrowRight');
    expect(document.activeElement).toBe(controls[1]);
    await press('ArrowLeft');
    expect(document.activeElement).toBe(controls[0]);
    // No control up there.
    expect((await press('ArrowUp')).defaultPrevented).toBe(false);
    // Alt and an arrow is the back button.
    const goBack = await press('ArrowRight', { altKey: true });
    expect(goBack.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(controls[0]);
  });
});
