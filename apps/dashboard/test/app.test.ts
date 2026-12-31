import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HubState } from '../src/hub/hub';
import { isDemoPage, versionOf } from '../src/version';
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
  vi.restoreAllMocks();
});

/** "08:05", as the clock of this machine has it. */
function clockAt(time: string) {
  const at = new Date(time);
  return [at.getHours(), at.getMinutes()]
    .map((n) => String(n).padStart(2, '0'))
    .join(':');
}

const NOT_SIGNED_IN: HubState = { is: 'not-signed-in', wasBefore: false };

describe('the place of the board', () => {
  it.each<[HubState, string]>([
    [SIGNED_IN, 'This browser is signed in.'],
    [NOT_SIGNED_IN, 'Not signed in. Run mctl hub open in a terminal.'],
    [
      { is: 'not-signed-in', wasBefore: true },
      'Not signed in. This browser was signed in before, but the hub does not know it now. It was removed with mctl hub devices, or the hub lost its list of devices: mctl hub status says whether it did. To sign in, run mctl hub open in a terminal.',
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
      'No agents yet This version of m-control cannot read an agent session yet. When it can, each session gets its place here. The hub knows no session, and 2 devices. This browser is signed in.'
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
      expect(page.querySelectorAll('mc-tile')).toHaveLength(n);
      expect(textOf('.says')).toBe('');
      expect(page.textContent).not.toMatch(/no agents|no session/i);
      expect(textOf('.lane h2')).toBe('Nothing needs you');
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
    expect(textOf('.clock')).toBe(clockAt('2026-12-30T12:00:00Z'));
    vi.setSystemTime(new Date('2026-12-31T07:41:00Z'));
    await new Promise((resolve) => setTimeout(resolve, 1100));
    await settle();
    expect(textOf('.clock')).toBe(clockAt('2026-12-31T07:41:00Z'));
  });

  // 12 hours, digits of its own, and no zero in front of the hour.
  it.each([
    ['en-US', '2026-12-30T14:30:00Z'],
    ['ar-EG', '2026-12-30T14:30:00Z'],
    ['es-ES', '2026-12-30T08:05:00Z'],
  ])('writes a time the same way in a browser in %s', async (language, now) => {
    const { DateTimeFormat } = Intl;
    vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(function (as, how) {
      return new DateTimeFormat(as ?? language, how);
    });
    vi.setSystemTime(new Date(now));
    const { hub, settle, textOf } = await openPage({ state: { is: 'silent' } });
    hub.heard.set(Date.now());
    await settle();
    expect(textOf('.clock')).toBe(clockAt(now));
    expect(textOf('mc-hub-gone')).toContain(`Since ${clockAt(now)}, for`);
  });
});

describe('the section About', () => {
  const openAbout = (state: HubState = SIGNED_IN) =>
    openPage({ at: '/#/settings/about', state });

  it.each<[HubState, string]>([
    [SIGNED_IN, 'Signed in since 30 December, as 3f9a1c2e.'],
    [
      { ...SIGNED_IN, since: '2025-03-01T10:00:00Z' },
      'Signed in since 1 March 2025, as 3f9a1c2e.',
    ],
    // Somebody has changed the storage.
    [{ ...SIGNED_IN, since: 'x' }, 'Signed in as 3f9a1c2e.'],
    [{ ...SIGNED_IN, device: 'x' }, 'Signed in since 30 December.'],
    [{ ...SIGNED_IN, since: 'x', device: '' }, 'Signed in.'],
    [NOT_SIGNED_IN, 'Not signed in.'],
    [{ is: 'not-signed-in', wasBefore: true }, 'Not signed in.'],
    [{ is: 'code-refused' }, 'Not signed in.'],
    [{ is: 'sign-in-failed' }, 'Not signed in.'],
    [{ is: 'not-allowed' }, 'The hub lets this browser see nothing.'],
    [{ is: 'full' }, 'The hub has too many pages open. This one tries again.'],
    [{ is: 'unfit' }, 'This page and the hub do not fit together.'],
    [{ is: 'silent' }, 'Not known while the hub does not answer.'],
    [{ is: 'starting' }, ''],
  ])('says for %j which device this screen is: %s', async (state, text) => {
    const { textOf } = await openAbout(state);
    expect(textOf('.facts div:nth-child(2)')).toBe(
      `This screen ${text}`.trim()
    );
  });

  it('says what the page is, and names the licence of each font', async () => {
    const { page, textOf } = await openAbout();
    expect(textOf('.facts div')).toBe('This page v1.2.3-dev');
    expect(textOf('.page')).toContain(
      'm-control is under the PolyForm Shield License 1.0.0.'
    );
    expect(textOf('.page')).toContain(
      'The fonts Barlow, Sofia Sans, Inter Tight, Atkinson and Iosevka are under the SIL Open Font License 1.1.'
    );
    expect(page.querySelector('.page [role=img]')).not.toBeNull();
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

describe('the page of a demo', () => {
  async function openDemo(state: HubState = SIGNED_IN, at = '/') {
    const opened = await openPage({ state, at });
    opened.hub.isDemo.set(true);
    await opened.settle();
    return opened;
  }

  it.each<[string, [number, number]]>([
    ['.lane-foot', [2560, 720]],
    ['.lane-foot', [844, 300]],
    ['.bar', [1920, 1080]],
    ['.bar', [3440, 1440]],
    ['.bar', [640, 900]],
  ])(
    'says so once, after the version in the %s, at %j',
    async (place, size) => {
      const { page, settle } = await openDemo();
      resizeTo(...size);
      await settle();
      expect(page.querySelectorAll('.demo-label')).toHaveLength(1);
      const label = page.querySelector(`${place} .version + .demo-label`);
      expect(label?.textContent).toBe('DEMO');
      expect(page.querySelector('mc-shell')?.classList).toContain('is-demo');
    }
  );

  it.each<HubState>([
    { is: 'starting' },
    { is: 'silent' },
    { is: 'full' },
    NOT_SIGNED_IN,
    { is: 'not-signed-in', wasBefore: true },
    { is: 'code-refused' },
    { is: 'sign-in-failed' },
    { is: 'not-allowed' },
    { is: 'unfit' },
  ])('says so, and names only its own commands, for %j', async (state) => {
    const { page } = await openDemo(state);
    expect(page.querySelector('.demo-label')).not.toBeNull();
    for (const command of page.querySelectorAll('code'))
      expect(command.textContent).toMatch(/^mctl hub \w+ --demo$/);
    // And there is no command outside of those.
    expect(page.textContent?.match(/mctl/g)?.length ?? 0).toBe(
      page.querySelectorAll('code').length
    );
  });

  it('says so over the settings, and with a notice', async () => {
    const { page, hub, click, settle } = await openDemo(
      SIGNED_IN,
      '/#/settings/appearance'
    );
    hub.notices.set(['store-replaced']);
    await settle();
    await click('mc-notices button');
    expect(page.querySelector('[role=dialog] code')?.textContent).toBe(
      'mctl hub status --demo'
    );
    expect(page.querySelector('.demo-label')).not.toBeNull();
  });

  it('is not the page of a real hub', async () => {
    const { page } = await openPage();
    expect(page.querySelector('.demo-label')).toBeNull();
    expect(page.querySelector('.is-demo')).toBeNull();
  });
});

describe('isDemoPage', () => {
  const pageWith = (content: string) => {
    const page = document.implementation.createHTMLDocument();
    page.head.innerHTML = content;
    return page;
  };
  it('is true only for the word that a demo hub writes', () => {
    const says = (word: string) =>
      isDemoPage(pageWith(`<meta name="m-control-demo" content="${word}">`));
    expect(says('yes')).toBe(true);
    for (const word of ['no', '', '%M_CONTROL_DEMO%', 'YES'])
      expect(says(word), word).toBe(false);
    expect(isDemoPage(pageWith(''))).toBe(false);
  });
});
