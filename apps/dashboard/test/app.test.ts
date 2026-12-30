import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SignInState } from '../src/hub/visit';
import { versionOf } from '../src/version';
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

const NOT_SIGNED_IN: SignInState = { is: 'not-signed-in', wasBefore: false };

describe('the place of the board', () => {
  it.each<[SignInState, string]>([
    [
      { is: 'signed-in', since: '2025-03-01T10:00:00Z' },
      'This browser is signed in since 1 March 2025.',
    ],
    [{ is: 'signed-in', since: 'x' }, 'This browser is signed in.'],
    [NOT_SIGNED_IN, 'Not signed in. Run mctl hub open in a terminal.'],
    [
      { is: 'not-signed-in', wasBefore: true },
      'Not signed in. This browser was signed in before, but the hub does not know it now. Run mctl hub open in a terminal.',
    ],
    [
      { is: 'code-refused' },
      'That code is used up or older than a minute. Run mctl hub open again.',
    ],
    [
      { is: 'sign-in-failed' },
      'The hub could not sign this browser in. mctl hub status says why.',
    ],
    [{ is: 'no-answer' }, 'The hub does not answer. Start it: mctl hub start'],
  ])('says for %j: %s', async (state, text) => {
    const { textOf } = await openPage({ state });
    if (state.is === 'signed-in')
      expect(textOf('[role=status] .says-small')).toBe(text);
    else expect(textOf('[role=status]')).toBe(text);
  });

  it('says on the first day that no agent can be read, and promises nothing', async () => {
    const { page, textOf } = await openPage();
    expect(textOf('[role=status]')).toBe(
      'No agents yet This version of m-control cannot read an agent session yet. When it can, each session gets its place here. This browser is signed in since 30 December.'
    );
    expect(textOf('.lane h2')).toBe('No agents');
    expect(textOf('.lane p')).toBe('This version reads none yet.');
    expect(page.textContent).not.toContain('Nothing needs you');
  });

  it('claims nothing about agents while the browser is not signed in, or nobody knows', async () => {
    const { page, known, settle, textOf } = await openPage({ state: null });
    expect(textOf('[role=status]')).toBe('');
    expect(page.textContent).toContain('v1.2.3-dev');
    expect(page.textContent).not.toContain('No agents');
    known.set(NOT_SIGNED_IN);
    await settle();
    expect(page.textContent).not.toContain('No agents');
    known.set(SIGNED_IN);
    await settle();
    expect(textOf('.lane')).toContain('No agents');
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
