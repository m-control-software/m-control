import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FONTS, THEMES } from '@m-control/tokens';
import { KEYS } from '../src/shell/settings/keys';
import { openPage, resizeTo } from './page';

/** The places after `#`, and the ways between them. */

beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.unstubAllGlobals();
  for (const name of ['mode', 'theme', 'font', 'motion'])
    delete document.documentElement.dataset[name];
});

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
    ['/#/settings/alerts', 'mc-settings'],
    ['/#/settings/agents', 'mc-no-such-place'],
    ['/#/agents', 'mc-no-such-place'],
    ['/#/settingsx', 'mc-no-such-place'],
    ['/#board', 'mc-no-such-place'],
  ])('%s is %s', async (at, place) => {
    const { page } = await openPage({ at });
    const places = [...page.querySelector('main .under')!.children].map(
      (one) => one.localName
    );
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
    expect(location.hash).toBe('#/settings/alerts');
    expect(page.querySelector('mc-settings')).not.toBeNull();
    await back();
    await settle();
    expect(page.querySelector('mc-board')).not.toBeNull();
  });
});

describe('the sections of the settings', () => {
  const sectionsOf = (page: HTMLElement) =>
    [...page.querySelectorAll('.sections-list a')].map((one) => [
      one.textContent.trim(),
      one.getAttribute('aria-current'),
    ]);

  it.each([
    ['/#/settings', 'Alerts'],
    ['/#/settings/alerts', 'Alerts'],
    ['/#/settings/appearance', 'Appearance'],
    ['/#/settings/keyboard', 'Keyboard'],
    ['/#/settings/about', 'About'],
  ])('%s is %s, and only what works is listed', async (at, name) => {
    const { page, textOf } = await openPage({ at });
    expect(textOf('.page h2')).toBe(name);
    expect(sectionsOf(page)).toEqual(
      ['Alerts', 'Appearance', 'Keyboard', 'About'].map((one) => [
        one,
        one === name ? 'page' : null,
      ])
    );
    // The lane stays.
    expect(textOf('.lane h2')).toBe('No sessions');
  });

  it('are left with one step back, however many were opened', async () => {
    const { page, click, settle } = await openPage();
    await click('.bar .btn');
    await click('.sections-list a:nth-child(2)');
    await click('.sections-list a:nth-child(3)');
    await click('.bar .btn');
    await click('.sections-list a:nth-child(4)');
    expect(location.hash).toBe('#/settings/about');
    await back();
    await settle();
    expect(page.querySelector('mc-board')).not.toBeNull();
  });

  it.each(['Close', 'Esc'])(
    'lead back to the place that was shown before: %s',
    async (how) => {
      const { click, press } = await openPage({ at: '/#/nowhere' });
      await click('.bar .btn');
      await click('.sections-list a:nth-child(3)');
      if (how === 'Esc') await press('Escape');
      else await click('.sections > .btn');
      expect(location.hash).toBe('#/nowhere');
    }
  );
});

describe('the focus', () => {
  const at = () => document.activeElement?.textContent.trim();

  it('is on the open section when the settings are opened, and on the next one after a step', async () => {
    const { page, click } = await openPage();
    page.querySelector<HTMLElement>('.bar .btn')!.focus();
    await click('.bar .btn');
    expect(at()).toBe('Alerts');
    await click('.sections-list a:nth-child(4)');
    expect(at()).toBe('About');
  });

  it('is nobody’s when the page is loaded', async () => {
    await openPage({ at: '/#/settings' });
    expect(document.activeElement).toBe(document.body);
  });

  it.each([
    [1920, 1080],
    [2560, 720],
  ])(
    'is on "Settings" after Esc, "Close" and back at %i × %i',
    async (...size) => {
      const { page, click, press, settle } = await openPage({ size });
      const to = page.querySelector<HTMLElement>(
        'a[href="#/settings/alerts"]'
      )!;
      const leave = {
        esc: () => press('Escape'),
        close: async () => {
          page.querySelector<HTMLElement>('.sections > .btn')!.focus();
          await click('.sections > .btn');
        },
        back: async () => {
          await back();
          await settle();
        },
      };
      for (const [how, act] of Object.entries(leave)) {
        to.click();
        await settle();
        expect(page.querySelector('mc-settings'), how).not.toBeNull();
        page.querySelector<HTMLElement>('.page button')!.focus();
        await act();
        expect(page.querySelector('mc-settings'), how).toBeNull();
        expect(document.activeElement, how).toBe(to);
      }
      // Also from a control that is still there.
      to.click();
      await settle();
      page.querySelector<HTMLElement>('.tab')?.focus();
      await press('Escape');
      expect(document.activeElement).toBe(to);
    }
  );

  it('is on "Settings" when the bar goes, and when it comes back', async () => {
    const { page, settle } = await openPage();
    const turn = async (width: number, height: number) => {
      resizeTo(width, height);
      await settle();
    };
    const settings = () => page.querySelector('a[href="#/settings/alerts"]');
    page.querySelector<HTMLElement>('.bar .btn')!.focus();
    await turn(2560, 720);
    expect(page.querySelector('.bar')).toBeNull();
    expect(document.activeElement).toBe(settings());
    await turn(1920, 1080);
    expect(document.activeElement).toBe(settings());
    // A strip has no tabs.
    page.querySelector<HTMLElement>('.tab')!.focus();
    await turn(2560, 720);
    expect(document.activeElement).toBe(settings());
    // Nobody else loses it, and nobody gets it who had none.
    (document.activeElement as HTMLElement).blur();
    await turn(1920, 1080);
    expect(document.activeElement).toBe(document.body);
    page.querySelector<HTMLElement>('mc-board')!.focus();
    await turn(2560, 720);
    expect(document.activeElement).toBe(page.querySelector('mc-board'));
  });

  it('stays on a tab that was pressed', async () => {
    const { page, click } = await openPage({ at: '/#/settings' });
    page.querySelector<HTMLElement>('.tab')!.focus();
    await click('.tab');
    expect(page.querySelector('mc-board')).not.toBeNull();
    expect(document.activeElement).toBe(page.querySelector('.tab'));
  });

  it('stays in a notice when the settings below it are left', async () => {
    const { page, hub, click, settle } = await openPage();
    await click('.bar .btn');
    hub.notices.set(['store-replaced']);
    await settle();
    await click('mc-notices button');
    const { activeElement } = document;
    expect(activeElement?.closest('[role=dialog]')).not.toBeNull();
    await back();
    await settle();
    expect(page.querySelector('mc-board')).not.toBeNull();
    expect(document.activeElement).toBe(activeElement);
  });
});

describe('the list of the keys', () => {
  it('is on the page', async () => {
    const { page } = await openPage({ at: '/#/settings/keyboard' });
    expect(
      [...page.querySelectorAll('.keys :is(dt, dd)')].map(
        (one) => one.textContent
      )
    ).toEqual(KEYS.flatMap(({ key, does }) => [key, does]));
  });

  it.each(['/#/', '/#/nowhere', '/#/settings/appearance'])(
    'is opened with ? from %s, and back leads out of it',
    async (at) => {
      const { page, press, router, settle } = await openPage();
      await router.navigateByUrl(at.slice(2));
      await settle();
      const event = await press('?', { shiftKey: true });
      expect(event.defaultPrevented).toBe(true);
      expect(location.hash).toBe('#/settings/keyboard');
      expect(document.activeElement?.textContent.trim()).toBe('Keyboard');
      await back();
      await settle();
      expect(page.querySelector('mc-settings')).toBeNull();
    }
  );

  it('is opened with ? from a control that is gone then', async () => {
    const { page, press } = await openPage({ at: '/#/settings/appearance' });
    page.querySelector<HTMLElement>('[role=radio]')!.focus();
    await press('?');
    expect(document.activeElement?.textContent.trim()).toBe('Keyboard');
  });

  it('stays closed while a text is typed, with Ctrl, and under a notice', async () => {
    const { page, hub, click, press, settle } = await openPage();
    const input = page.appendChild(document.createElement('input'));
    input.focus();
    await press('?');
    input.remove();
    await press('?', { ctrlKey: true });
    hub.notices.set(['store-replaced']);
    await settle();
    await click('mc-notices button');
    await press('?');
    expect(page.querySelector('mc-board')).not.toBeNull();
    expect(page.querySelector('[role=dialog]')).not.toBeNull();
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
      at: '/#/settings/appearance',
      state: { is: 'silent' },
    });
    expect(checked(page)).toEqual(['Panel', 'System', 'Barlow', 'Full']);
    await click('[aria-labelledby=brightness] :nth-child(2)');
    expect(checked(page)).toEqual(['Panel', 'Dark', 'Barlow', 'Full']);
    expect(document.documentElement.dataset['mode']).toBe('dark');
    await click('[aria-labelledby=brightness] :nth-child(1)');
    expect(document.documentElement.dataset['mode']).toBeUndefined();
  });

  it('offer every theme and font, and both kinds of motion', async () => {
    const { page, click } = await openPage({ at: '/#/settings/appearance' });
    const namesOf = (group: string) =>
      [...page.querySelectorAll(`[aria-labelledby=${group}] button`)].map(
        (one) => one.textContent.trim()
      );
    const names = (all: object) =>
      Object.values(all).map((one: { name: string }) => one.name);
    expect(namesOf('theme')).toEqual(names(THEMES));
    expect(namesOf('font')).toEqual(names(FONTS));
    await click('[data-theme=contrast]');
    await click('[aria-labelledby=motion] :nth-child(2)');
    // It has no file, so it is there at once.
    await click('[aria-labelledby=font] button:last-child');
    expect(checked(page)).toEqual([
      'High contrast',
      'System',
      'System',
      'Reduced',
    ]);
    expect({ ...document.documentElement.dataset }).toMatchObject({
      theme: 'contrast',
      font: 'system',
      motion: 'reduced',
    });
  });

  it('say that nothing moves when the system wants it so', async () => {
    const { page, system, settle } = await openPage({
      at: '/#/settings/appearance',
    });
    expect(page.textContent).not.toContain('less motion');
    system.matches = true;
    system.dispatchEvent(new Event('change'));
    await settle();
    expect(page.querySelector('.page p')?.textContent).toBe(
      'The system asks for less motion, so nothing moves with either.'
    );
    expect(checked(page)).toContain('Full');
  });

  it('are closed with their button and with Esc', async () => {
    const { page, click, press } = await openPage({
      at: '/#/settings/appearance',
    });
    await click('.sections > .btn');
    expect(page.querySelector('mc-board')).not.toBeNull();
    await click('.bar .btn');
    await press('Escape');
    expect(page.querySelector('mc-board')).not.toBeNull();
  });

  it('stay when something over them takes Esc', async () => {
    const { page, press } = await openPage({ at: '/#/settings/appearance' });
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
    const { page, press } = await openPage({ at: '/#/settings/appearance' });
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

  it('down leads through the whole list of the sections, also to one that is scrolled away below "Close"', async () => {
    const { page, press } = await openPage({ at: '/#/settings/keyboard' });
    const put = (one: Element, y: number) => {
      one.getBoundingClientRect = () => new DOMRect(0, y, 50, 48);
    };
    // As in a window of 640 × 240.
    for (const one of page.querySelectorAll('a, button')) put(one, -500);
    const sections = [
      ...page.querySelectorAll<HTMLElement>('.sections-list a'),
    ];
    for (const [i, one] of sections.entries()) put(one, 24 + i * 52);
    const close = page.querySelector<HTMLElement>('.sections > .btn')!;
    put(close, 178);
    sections[2].focus();
    await press('ArrowDown');
    expect(document.activeElement).toBe(sections[3]);
    put(close, 230);
    await press('ArrowDown');
    expect(document.activeElement).toBe(close);
  });

  describe('in the page of a section', () => {
    /** jsdom lays nothing out, so the page says how high it is, and where everything on it is. */
    async function openLow(at: string) {
      const opened = await openPage({ at, size: [844, 300] });
      const { page } = opened;
      const section = page.querySelector<HTMLElement>('.page')!;
      Object.defineProperties(section, {
        scrollHeight: { value: 900 },
        clientHeight: { value: 300 },
      });
      // As the browser does for a part that scrolls and has no control.
      if (!section.querySelector('button')) section.tabIndex = 0;
      const put = (one: Element, x: number, y: number) => {
        one.getBoundingClientRect = () => new DOMRect(x, y, 50, 40);
      };
      for (const [i, one] of page.querySelectorAll('.sections a').entries())
        put(one, 0, i * 50);
      for (const [i, one] of section.querySelectorAll('button').entries())
        put(one, 200, 100 + i * 50);
      for (const one of page.querySelectorAll('.lane a')) put(one, -100, 250);
      section.getBoundingClientRect = () => new DOMRect(200, 0, 400, 300);
      return { ...opened, section };
    }

    it('without a control: right leads into it, up and down scroll it, left leads out', async () => {
      const { page, section, press } = await openLow('/#/settings/keyboard');
      page.querySelector<HTMLElement>('.sections .is-open')!.focus();
      expect((await press('ArrowRight')).defaultPrevented).toBe(true);
      expect(document.activeElement).toBe(section);
      for (const scrollTop of [0, 300, 600]) {
        section.scrollTop = scrollTop;
        for (const key of ['ArrowDown', 'ArrowUp']) {
          // The browser scrolls, and the focus stays also at an end.
          expect((await press(key)).defaultPrevented).toBe(false);
          expect(document.activeElement).toBe(section);
        }
      }
      await press('ArrowLeft');
      expect(document.activeElement?.closest('.sections')).not.toBeNull();
    });

    it('right leads from the list into it, also when a control of the bar is nearer', async () => {
      const { page, press } = await openPage({ at: '/#/settings/appearance' });
      const put = (one: Element, x: number, y: number) => {
        one.getBoundingClientRect = () => new DOMRect(x, y, 50, 40);
      };
      // As in a window of 640 × 480.
      for (const one of page.querySelectorAll('a, button')) put(one, 0, 0);
      const [open] = page.querySelectorAll<HTMLElement>('.sections a');
      put(open, 200, 100);
      put(page.querySelector('.bar .btn')!, 500, 0);
      const choices = page.querySelectorAll('.page button');
      for (const [i, one] of choices.entries()) put(one, 400, 250 + i * 50);
      open.focus();
      await press('ArrowRight');
      expect(document.activeElement).toBe(choices[0]);
    });

    it('is no stop when all of it is shown', async () => {
      const { page, press } = await openPage({ at: '/#/settings/keyboard' });
      const link = page.querySelector<HTMLElement>('.sections .is-open')!;
      link.focus();
      page.querySelector('.page')!.getBoundingClientRect = () =>
        new DOMRect(2000, 0, 50, 50);
      link.getBoundingClientRect = () => new DOMRect(1500, 0, 50, 50);
      expect((await press('ArrowRight')).defaultPrevented).toBe(false);
      expect(document.activeElement).toBe(link);
    });

    it('with controls: down leads to the last one, then scrolls, and leaves only at the end', async () => {
      const { section, press, page } = await openLow('/#/settings/appearance');
      const all = [...section.querySelectorAll<HTMLElement>('button')];
      all.at(-2)!.focus();
      await press('ArrowDown');
      expect(document.activeElement).toBe(all.at(-1));
      // What is below the last control.
      section.scrollTop = 550;
      expect((await press('ArrowDown')).defaultPrevented).toBe(false);
      expect(document.activeElement).toBe(all.at(-1));
      section.scrollTop = 600;
      const close = page.querySelector<HTMLElement>('.sections > .btn')!;
      close.getBoundingClientRect = () => new DOMRect(0, 2000, 50, 40);
      await press('ArrowDown');
      expect(document.activeElement).toBe(close);
      // And above the first one.
      all[0].focus();
      section.scrollTop = 40;
      expect((await press('ArrowUp')).defaultPrevented).toBe(false);
      expect(document.activeElement).toBe(all[0]);
    });
  });
});
