import { TestBed } from '@angular/core/testing';
import type { Notice } from '@m-control/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type HubState } from '../src/hub/hub';
import { Now } from '../src/now';
import { sessionOf } from './fake-hub';
import { openPage, SIGNED_IN, textOf } from './page';

/** What the lane says about the hub, and how a notice is read and closed by mouse and keyboard. */

const NOW = new Date('2026-12-30T12:00:00Z').getTime();

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ toFake: ['Date', 'performance'], now: NOW });
});
afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function show(state: HubState, at = '/') {
  const opened = await openPage({ state, at });
  const { page } = opened;
  return {
    ...opened,
    gone: () => textOf(page.querySelector('mc-hub-gone')),
    row: () => page.querySelector<HTMLElement>('mc-notices button'),
    opened: () => page.querySelector<HTMLElement>('[role=dialog]'),
    gotIt: () =>
      page.querySelector<HTMLElement>('[role=dialog] button') as HTMLElement,
  };
}

describe('a hub that does not answer', () => {
  const MIN = 60_000;
  const at = (ms: number) =>
    new Date(NOW - ms).toLocaleTimeString('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
    });

  it.each([
    [0, `Since ${at(0)}, for 1 s.`],
    [7000, `Since ${at(7000)}, for 7 s.`],
    [3 * MIN + 59_000, `Since ${at(3 * MIN + 59_000)}, for 3 min.`],
    [65 * MIN, `Since ${at(65 * MIN)}, for 1 h 05.`],
    // A clock that was set back.
    [-5000, `Since ${at(-5000)}, for 1 s.`],
  ])('is told with the time, %d ms ago', async (ms, since) => {
    const { hub, gone, settle } = await show({ is: 'silent' });
    hub.heard.set(NOW - ms);
    await settle();
    expect(gone()).toBe(
      `Can’t tell The hub does not answer. ${since} mctl hub status says more. This page goes on by itself.`
    );
  });

  it('is told with the day when that was not today', async () => {
    const { hub, gone, settle } = await show({ is: 'silent' });
    hub.heard.set(NOW - 3 * 24 * 60 * MIN);
    await settle();
    expect(gone()).toContain('on 27 December, for 3 d.');
  });

  it('is told without a time when it was not heard in this visit', async () => {
    const { gone } = await show({ is: 'silent' });
    expect(gone()).not.toContain('Since');
  });

  it('is told with where the board is from, when there is one', async () => {
    const { hub, gone, settle } = await show({ is: 'silent' });
    hub.heard.set(NOW - 3 * MIN);
    hub.sessions.set([sessionOf(1)]);
    await settle();
    expect(gone()).toContain('for 3 min. The board shows what it said last. ');
  });

  it('counts on by the clock, and tells a screen reader only once', async () => {
    const { hub, page, gone, settle } = await show({ is: 'silent' });
    hub.heard.set(NOW - 3000);
    await settle();
    vi.setSystemTime(NOW + 57_000);
    TestBed.inject(Now).read();
    await settle();
    expect(gone()).toContain('for 1 min.');
    const age = page.querySelector('mc-hub-gone [aria-live=off]');
    expect(textOf(age)).toMatch(/^Since .* for 1 min\.$/);
    const place = page.querySelector('mc-hub-gone [role=status]');
    expect(place?.getAttribute('aria-atomic')).toBe('false');
  });
});

describe('the notices', () => {
  async function withNotices(...kinds: Notice['kind'][]) {
    const shown = await show(SIGNED_IN, '/#/settings');
    shown.hub.notices.set(kinds);
    await shown.settle();
    return shown;
  }
  const wait = (ms: number) => vi.advanceTimersByTime(ms);

  it('have no row when there is nothing to say', async () => {
    const { row, opened } = await show(SIGNED_IN);
    expect(row()).toBeNull();
    expect(opened()).toBeNull();
  });

  it.each<[Notice['kind'], string, string]>([
    [
      'store-replaced',
      'Hub: began an empty store',
      'The hub began an empty store Its store was damaged when it started, so what it had kept is gone. The limits of a wait are 10 and 30 minutes again. mctl hub status says where the damaged file is.',
    ],
    [
      'devices-lost',
      'Hub: lost its devices',
      'The hub lost its list of devices The file was damaged, so every browser has to sign in again. mctl hub status says where the damaged file is.',
    ],
    [
      'devices-not-opened',
      'Hub: devices not opened',
      'The hub could not open its list of devices Nobody can sign in until it is started again. mctl hub status says why.',
    ],
    [
      'config-not-used',
      'Hub: config not used',
      'The hub could not use the config So it reads only one config folder of each agent, and sessions can be missing here. mctl doctor says what is wrong. After you have corrected it, start the hub again.',
    ],
  ])('have a text for %s', async (kind, short, whole) => {
    const { row, opened, settle } = await withNotices(kind);
    expect(textOf(row())).toBe(`${short}Read`);
    row()?.click();
    await settle();
    expect(textOf(opened()?.querySelector('.notice-text'))).toBe(whole);
  });

  it('open with a click, and close with "Got it" after a second', async () => {
    const { hub, row, opened, gotIt, settle, page } =
      await withNotices('store-replaced');
    row()?.click();
    await settle();
    expect(document.activeElement).toBe(page.querySelector('.notice-text'));
    wait(900);
    gotIt().click();
    expect(hub.close).not.toHaveBeenCalled();
    wait(100);
    gotIt().click();
    await settle();
    expect(hub.close.mock.calls).toEqual([['store-replaced']]);
    expect(opened()).toBeNull();
    expect(row()).toBeNull();
    // Not lost: the next Tab goes on from here.
    expect(document.activeElement).toBe(page.querySelector('mc-notices'));
  });

  it('close with Esc, and not before they are open', async () => {
    const { hub, row, opened, settle, press, page } = await withNotices(
      'store-replaced',
      'devices-lost'
    );
    expect(textOf(row())).toBe('Hub: 2 noticesRead');
    row()?.click();
    await settle();
    await press('Escape');
    expect(hub.close).toHaveBeenCalledTimes(2);
    expect(opened()).toBeNull();
    // The settings below stay, and the next Esc is for them.
    expect(page.querySelector('mc-settings')).not.toBeNull();
    await press('Escape');
    expect(page.querySelector('mc-settings')).toBeNull();
  });

  it('let nobody reach what is below them', async () => {
    const { row, page, settle, press, click } =
      await withNotices('store-replaced');
    const below = page.querySelector<HTMLElement>('main .page button')!;
    expect(below.closest('[inert]')).toBeNull();
    row()?.click();
    await settle();
    expect(below.closest('[inert]')).not.toBeNull();
    // Neither do the arrows. jsdom lays nothing out.
    for (const [i, one] of [
      ...page.querySelectorAll<HTMLElement>('a, button, .notice-text'),
    ].entries())
      one.getBoundingClientRect = () => new DOMRect(i * 100, 0, 50, 50);
    for (let i = 0; i < 20; i += 1) {
      await press('ArrowRight');
      expect(document.activeElement?.closest('[inert]')).toBeNull();
    }
    // Another place that is opened meanwhile is below them too.
    await click('.tab');
    expect(page.querySelector('mc-board')?.closest('[inert]')).not.toBeNull();
    await press('Escape');
    expect(page.querySelector('mc-board')?.closest('[inert]')).toBeNull();
  });

  it('keep the focus with every arrow key, and only their own controls get it', async () => {
    const { row, page, settle, press } = await withNotices(
      'store-replaced',
      'devices-lost'
    );
    row()?.click();
    await settle();
    // As on a desktop: "Settings" is above and on the right, and nearer than the next notice.
    const put = (one: Element, x: number, y: number) => {
      one.getBoundingClientRect = () => new DOMRect(x, y, 50, 40);
    };
    for (const one of page.querySelectorAll('a, button')) put(one, 0, 20);
    put(page.querySelector('.bar .btn')!, 460, 0);
    const [first, second] = page.querySelectorAll('.notice .btn');
    put(page.querySelector('.notice-text')!, 400, 50);
    put(first, 450, 100);
    put(second, 450, 400);
    const at = () => document.activeElement;
    // Nothing is up there but the text, which the browser scrolls.
    expect((await press('ArrowUp')).defaultPrevented).toBe(false);
    expect(at()).toBe(page.querySelector('.notice-text'));
    await press('ArrowDown');
    expect(at()).toBe(first);
    expect((await press('ArrowUp')).defaultPrevented).toBe(false);
    expect((await press('ArrowRight')).defaultPrevented).toBe(false);
    expect(at()).toBe(first);
    await press('ArrowDown');
    expect(at()).toBe(second);
    // From the lane, where Tab leads to, they lead back.
    row()?.focus();
    await press('ArrowRight');
    expect(at()?.closest('[role=dialog]')).not.toBeNull();
  });

  it('close one by one, each after its second', async () => {
    const { hub, row, opened, gotIt, settle, page } = await withNotices(
      'store-replaced',
      'devices-lost'
    );
    row()?.click();
    await settle();
    wait(1000);
    gotIt().click();
    await settle();
    expect(textOf(opened())).toContain('lost its list');
    expect(document.activeElement).toBe(page.querySelector('.notice-text'));
    // The second one is where the first was.
    gotIt().click();
    expect(hub.close).toHaveBeenCalledTimes(1);
    wait(1000);
    gotIt().click();
    await settle();
    expect(opened()).toBeNull();
  });

  it('do not open by themselves with the next one', async () => {
    const { hub, row, opened, settle } = await withNotices('store-replaced');
    row()?.click();
    await settle();
    // Another tab has closed it.
    hub.notices.set([]);
    await settle();
    hub.notices.set(['devices-lost']);
    await settle();
    expect(row()).not.toBeNull();
    expect(opened()).toBeNull();
  });
});
