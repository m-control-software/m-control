import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { Notice } from '@m-control/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App, VERSION } from '../src/app';
import { Hub, type HubState } from '../src/hub/hub';
import { versionOf } from '../src/version';
import { deviceOf, sessionOf } from './fake-hub';

/** What a person reads, and what the three components of the hub do by touch, mouse and keyboard. */

const NOW = new Date('2026-12-30T12:00:00Z').getTime();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'performance'], now: NOW });
});
afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
});

/** A hub that is as the test says. */
function hubOf(state: HubState) {
  const notices = signal<Notice['kind'][]>([]);
  return {
    state: signal(state),
    heard: signal<number | null>(null),
    now: signal(NOW),
    sessions: signal([sessionOf(1)].slice(1)),
    devices: signal([deviceOf(1), deviceOf(2)]),
    notices,
    close: vi.fn((kind: Notice['kind']) =>
      notices.update((all) => all.filter((one) => one !== kind))
    ),
  };
}

/** As it is read: a block ends a line, and here a space does. */
const textOf = (element: Element | null | undefined) =>
  element?.innerHTML
    .replace(/<!--.*?-->/g, '')
    .replace(/<\/(?:p|h2|div|section|button)>/g, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim();

async function show(state: HubState) {
  const hub = hubOf(state);
  TestBed.configureTestingModule({
    providers: [
      { provide: VERSION, useValue: 'v1.2.3-dev' },
      { provide: Hub, useValue: hub },
    ],
  });
  const fixture = TestBed.createComponent(App);
  const page = fixture.nativeElement as HTMLElement;
  // Only what is in the document can have the focus.
  document.body.append(page);
  await fixture.whenStable();
  return {
    hub,
    page,
    settle: () => fixture.whenStable(),
    says: () => textOf(page.querySelector('.door-state')),
    gone: () => textOf(page.querySelector('mc-hub-gone')),
    board: () => textOf(page.querySelector('mc-board-says')),
    row: () => page.querySelector<HTMLElement>('mc-notices button'),
    opened: () => page.querySelector<HTMLElement>('[role=dialog]'),
    gotIt: () =>
      page.querySelector<HTMLElement>('[role=dialog] button') as HTMLElement,
  };
}

describe('the page', () => {
  it.each<[HubState, string]>([
    [
      { is: 'live', since: '2026-12-30T10:00:00Z' },
      'Signed in since 30 December.',
    ],
    [
      { is: 'live', since: '2025-03-01T10:00:00Z' },
      'Signed in since 1 March 2025.',
    ],
    [{ is: 'live', since: 'x' }, 'Signed in.'],
    [
      { is: 'not-signed-in', wasBefore: false },
      'Not signed in. Run mctl hub open in a terminal.',
    ],
    [
      { is: 'not-signed-in', wasBefore: true },
      'Not signed in. This browser was signed in before, but the hub does not know it now. mctl hub status says whether its list of devices is the reason. To sign in, run mctl hub open in a terminal.',
    ],
    [
      { is: 'code-refused' },
      'That code is used up or older than a minute. Run mctl hub open again.',
    ],
    [
      { is: 'sign-in-failed' },
      'The hub could not sign this browser in. mctl hub status says why.',
    ],
    [
      { is: 'not-allowed' },
      'The hub lets this browser see nothing. Run mctl hub open to sign it in anew.',
    ],
    [{ is: 'full' }, 'The hub has too many pages open. This one tries again.'],
    [
      { is: 'unfit' },
      'This page and the hub do not fit together. Start the hub again: mctl hub stop, then mctl hub start.',
    ],
    [{ is: 'silent' }, ''],
  ])('says for %j: %s', async (state, text) => {
    const { says, gone, board } = await show(state);
    expect(says()).toBe(text);
    // Exactly one thing at a time.
    if (state.is !== 'silent') expect(gone()).toBe('');
    if (state.is !== 'live') expect(board()).toBe('');
  });

  it('has its logo and the version before it knows more, and claims nothing', async () => {
    const { page, says, gone, board } = await show({ is: 'starting' });
    expect([says(), gone(), board()]).toEqual(['', '', '']);
    expect(page.querySelector('img')?.alt).toBe('m-control');
    expect(page.textContent).toContain('v1.2.3-dev');
  });
});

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

  it('counts on by the clock, and tells a screen reader only once', async () => {
    const { hub, page, gone, settle } = await show({ is: 'silent' });
    hub.heard.set(NOW - 3000);
    await settle();
    hub.now.set(NOW + 57_000);
    await settle();
    expect(gone()).toContain('for 1 min.');
    const age = page.querySelector('mc-hub-gone [aria-live=off]');
    expect(textOf(age)).toMatch(/^Since .* for 1 min\.$/);
    const place = page.querySelector('mc-hub-gone [role=status]');
    expect(place?.getAttribute('aria-atomic')).toBe('false');
  });
});

describe('the area of the board', () => {
  const LIVE: HubState = { is: 'live', since: '2026-12-30T10:00:00Z' };

  it.each([
    [0, 1, 'No agents yet. The hub knows no session, and 1 device.'],
    [
      1,
      2,
      '1 session, not shown yet. This version of m-control cannot draw a session. The hub knows 1 of them, and 2 devices.',
    ],
    [
      3,
      1,
      '3 sessions, not shown yet. This version of m-control cannot draw a session. The hub knows 3 of them, and 1 device.',
    ],
  ])('says with %d sessions and %d devices: %s', async (s, d, text) => {
    const { hub, board, settle } = await show(LIVE);
    hub.sessions.set(Array.from({ length: s }, (_, i) => sessionOf(i)));
    hub.devices.set(Array.from({ length: d }, (_, i) => deviceOf(i)));
    await settle();
    expect(board()).toBe(text);
    hub.state.set({ is: 'silent' });
    await settle();
    expect(board()).toBe('');
  });
});

describe('the notices', () => {
  const LIVE: HubState = { is: 'live', since: '2026-12-30T10:00:00Z' };
  async function withNotices(...kinds: Notice['kind'][]) {
    const shown = await show(LIVE);
    shown.hub.notices.set(kinds);
    await shown.settle();
    return shown;
  }
  const wait = (ms: number) => vi.advanceTimersByTime(ms);
  const press = (key: string) =>
    (document.activeElement ?? document.body).dispatchEvent(
      new KeyboardEvent('keydown', { key, bubbles: true })
    );

  it('have no row when there is nothing to say', async () => {
    const { row, opened } = await show(LIVE);
    expect(row()).toBeNull();
    expect(opened()).toBeNull();
  });

  it.each<[Notice['kind'], string, string]>([
    [
      'store-replaced',
      'Hub: began an empty store',
      'The hub began an empty store Its store was damaged when it started, so what it had kept is gone. mctl hub status says where the damaged file is.',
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
    const { hub, row, opened, settle } = await withNotices(
      'store-replaced',
      'devices-lost'
    );
    press('Escape');
    expect(hub.close).not.toHaveBeenCalled();
    expect(textOf(row())).toBe('Hub: 2 noticesRead');
    row()?.click();
    await settle();
    press('Escape');
    await settle();
    expect(hub.close).toHaveBeenCalledTimes(2);
    expect(opened()).toBeNull();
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

describe('the version', () => {
  const pageWith = (head: string) =>
    new DOMParser().parseFromString(`<head>${head}</head>`, 'text/html');

  it('is the one that the hub has written into the page', () => {
    const page = pageWith(
      '<meta name="m-control-version" content="0.4.0-dev">'
    );
    expect(versionOf(page)).toBe('v0.4.0-dev');
  });

  it('is "dev server" when nobody has', () => {
    expect(
      versionOf(
        pageWith(
          '<meta name="m-control-version" content="%M_CONTROL_VERSION%">'
        )
      )
    ).toBe('dev server');
    expect(versionOf(pageWith(''))).toBe('dev server');
  });
});
