import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HubState } from '../src/hub/hub';
import { versionOf } from '../src/version';
import { sessionOf } from './fake-hub';
import { openPage, resizeTo, SIGNED_IN } from './page';

/** What a person reads, and where. */

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-30T12:00:00Z') });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const NOT_SIGNED_IN: HubState = { is: 'not-signed-in', wasBefore: false };

describe('the place of the board', () => {
  it.each<[HubState, string]>([
    [
      { is: 'live', since: '2025-03-01T10:00:00Z' },
      'This browser is signed in since 1 March 2025.',
    ],
    [{ is: 'live', since: 'x' }, 'This browser is signed in.'],
    [NOT_SIGNED_IN, 'Not signed in. Run mctl hub open in a terminal.'],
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
    // The lane says it.
    [{ is: 'silent' }, ''],
    [{ is: 'starting' }, ''],
  ])('says for %j: %s', async (state, text) => {
    const { page, textOf } = await openPage({ state });
    if (state.is === 'live') expect(textOf('.says > .says-small')).toBe(text);
    else {
      expect(textOf('.says')).toBe(text);
      expect(page.textContent).not.toContain('No agents');
    }
    // Exactly one thing at a time.
    expect(textOf('.gone')).toBe(
      state.is === 'silent'
        ? 'Can’t tell The hub does not answer. mctl hub status says more. This page goes on by itself.'
        : ''
    );
  });

  it('says on the first day that no agent can be read, and promises nothing', async () => {
    const { page, textOf } = await openPage();
    expect(textOf('.says')).toBe(
      'No agents yet This version of m-control cannot read an agent session yet. When it can, each session gets its place here. The hub knows no session, and 2 devices. This browser is signed in since 30 December.'
    );
    expect(textOf('.lane h2')).toBe('No agents');
    expect(textOf('.lane-body p')).toBe('This version reads none yet.');
    expect(page.textContent).not.toContain('Nothing needs you');
  });

  it.each([1, 3])(
    'never says that there are no agents while the hub has %d',
    async (n) => {
      const { page, hub, settle, textOf } = await openPage();
      hub.sessions.set(Array.from({ length: n }, (_, i) => sessionOf(i)));
      await settle();
      const sessions = n === 1 ? '1 session' : `${n} sessions`;
      expect(textOf('.says')).toBe(
        `${sessions}, not shown yet This version of m-control cannot draw a session. The hub knows ${sessions}, and 2 devices. This browser is signed in since 30 December.`
      );
      expect(page.textContent).not.toMatch(/no agents|no session/i);
      expect(textOf('.lane-body')).toBe('');
      hub.sessions.set([]);
      await settle();
      expect(textOf('.lane h2')).toBe('No agents');
    }
  );

  it('claims nothing about agents while the browser is not signed in, or nobody knows', async () => {
    const { page, hub, settle, textOf } = await openPage({
      state: { is: 'starting' },
    });
    expect(textOf('.says')).toBe('');
    expect(page.textContent).toContain('v1.2.3-dev');
    expect(page.textContent).not.toContain('No agents');
    hub.state.set(NOT_SIGNED_IN);
    await settle();
    expect(page.textContent).not.toContain('No agents');
    hub.state.set(SIGNED_IN);
    await settle();
    expect(textOf('.lane')).toContain('No agents');
    // What it had is old then.
    hub.state.set({ is: 'silent' });
    await settle();
    expect(page.textContent).not.toMatch(/No agents|devices/);
  });
});

describe('the shell', () => {
  const partsOf = (page: HTMLElement) => ({
    layout: document.documentElement.dataset['layout'],
    bar: page.querySelector('.bar') !== null,
    foot: page.querySelector('.lane-foot') !== null,
    letters: page.querySelectorAll('.logo path').length > 2,
    tabs: [...page.querySelectorAll('.tab')].map((tab) => tab.textContent),
    stacked: page.querySelector('.is-stacked') !== null,
    // Once each, wherever they are.
    clocks: page.querySelectorAll('.clock').length,
    settings: page.querySelectorAll('a[href="#/settings/appearance"]').length,
    versions: page.textContent.split('v1.2.3-dev').length - 1,
  });
  const ONCE = { clocks: 1, settings: 1, versions: 1 };
  const DESKTOP = {
    layout: 'desktop',
    bar: true,
    foot: false,
    letters: true,
    tabs: ['Agents'],
    stacked: false,
    ...ONCE,
  };
  const STRIP = {
    ...DESKTOP,
    layout: 'strip',
    bar: false,
    foot: true,
    letters: false,
    tabs: [],
  };

  it.each([
    [2560, 720, STRIP],
    [844, 300, STRIP],
    [1920, 1080, DESKTOP],
    [3440, 1440, { ...DESKTOP, layout: 'ultrawide' }],
    [960, 1040, { ...DESKTOP, stacked: true }],
  ])('has its parts at %i × %i', async (width, height, parts) => {
    const { page } = await openPage({ size: [width, height] });
    expect(partsOf(page)).toEqual(parts);
    // Also for somebody who is not signed in.
    expect(page.querySelector('[role=img]')?.ariaLabel ?? 'm-control').toBe(
      'm-control'
    );
  });

  it('is the same for a browser that is not signed in', async () => {
    const { page } = await openPage({ state: NOT_SIGNED_IN });
    expect(partsOf(page)).toEqual(DESKTOP);
  });

  it('follows the window, and holds at a border', async () => {
    const { page, settle } = await openPage({ size: [1920, 1080] });
    const layoutAt = async (width: number, height: number) => {
      resizeTo(width, height);
      await settle();
      expect(page.querySelector('.bar') === null).toBe(
        document.documentElement.dataset['layout'] === 'strip'
      );
      return document.documentElement.dataset['layout'];
    };
    expect(await layoutAt(1920, 950)).toBe('desktop');
    expect(await layoutAt(1920, 900)).toBe('ultrawide');
    expect(await layoutAt(1920, 970)).toBe('ultrawide');
    expect(await layoutAt(1920, 600)).toBe('strip');
    expect(await layoutAt(1920, 1080)).toBe('desktop');
  });

  it('shows the time of the clock, also after the machine has slept', async () => {
    const { settle, textOf } = await openPage();
    const timeAt = (time: string) =>
      new Intl.DateTimeFormat(undefined, { timeStyle: 'short' })
        .format(new Date(time))
        .replace(/\s/g, ' ');
    expect(textOf('.clock')).toBe(timeAt('2026-12-30T12:00:00Z'));
    vi.setSystemTime(new Date('2026-12-31T07:41:00Z'));
    await new Promise((resolve) => setTimeout(resolve, 1100));
    await settle();
    expect(textOf('.clock')).toBe(timeAt('2026-12-31T07:41:00Z'));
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
