import type { SharedSettings } from '@m-control/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChangeResult } from '../src/hub/change-settings';
import type { HubState } from '../src/hub/hub';
import { settingsOf } from './fake-hub';
import { openPage, SIGNED_IN, textOf } from './page';

/** The section Alerts: what it shows, what a press asks the hub for, and what it says when that fails. */

const ALERT = 'Mark on the wait bars at';
const TAKEOVER = 'Wait bars are full at';
const SILENT: HubState = { is: 'silent' };

beforeEach(() => localStorage.clear());
afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

async function open(
  settings: SharedSettings | null = settingsOf(10, 30),
  state: HubState = SIGNED_IN
) {
  const opened = await openPage({ at: '/#/settings/alerts', state });
  const { page, hub, settle } = opened;
  hub.settings.set(settings);
  await settle();
  const row = (name: string) =>
    [...page.querySelectorAll('mc-stepper')].find(
      (one) => one.getAttribute('aria-label') === name
    )!;
  const button = (name: string, which: 'less' | 'more') =>
    row(name).querySelector<HTMLElement>(`button[aria-label$=${which}]`)!;
  return {
    ...opened,
    button,
    /** What both rows say. */
    values: () =>
      [ALERT, TAKEOVER].map((name) =>
        textOf(row(name).querySelector('output'))
      ),
    /** Presses it so often, before anything else happens. */
    async tap(name: string, which: 'less' | 'more', times = 1) {
      for (let i = 0; i < times; i++) button(name, which).click();
      await settle();
    },
    isOff: (name: string, which: 'less' | 'more') =>
      button(name, which).getAttribute('aria-disabled') === 'true',
    says: () => textOf(page.querySelector('mc-alerts-page [role=status]')),
    asked: () => hub.changeSettings.mock.calls.map(([change]) => change),
    /** The hub answers the oldest request. Before that it tells the new settings, when it has some. */
    async answer(result: ChangeResult, told?: SharedSettings) {
      if (told) hub.settings.set(told);
      hub.answers.shift()!(result);
      // The page hears of it a little later.
      await new Promise((resolve) => setTimeout(resolve));
      await settle();
    },
    bar: () => {
      const limits = page.querySelector<HTMLElement>('.limits')!;
      return [
        limits.style.getPropertyValue('--wait-mark-at'),
        limits.querySelector<HTMLElement>('.wait i')!.style.width,
      ];
    },
  };
}

describe('the section Alerts', () => {
  it('shows the limits of the hub, says whose they are, and promises no alert', async () => {
    const { page, values, bar } = await open(settingsOf(15, 60));
    expect(values()).toEqual(['15 min', '60 min']);
    expect(bar()).toEqual(['25%', '13%']);
    const text = textOf(page.querySelector('mc-alerts-page'));
    expect(text).toContain('All screens');
    expect(text).toContain('No alert comes yet.');
    expect(text).not.toMatch(/take over the strip|alert when/i);
  });

  it('shows a press at once, and has the hub do it', async () => {
    const { tap, values, asked, answer, bar } = await open();
    await tap(ALERT, 'more');
    expect(values()).toEqual(['15 min', '30 min']);
    expect(bar()[0]).toBe('50%');
    expect(asked()).toEqual([{ alertMin: 15 }]);
    await answer('ok', settingsOf(15, 30));
    expect(values()).toEqual(['15 min', '30 min']);
  });

  it('asks once at a time, and then for the last choice', async () => {
    const { tap, values, asked, answer } = await open();
    await tap(ALERT, 'more', 3);
    expect(values()).toEqual(['25 min', '30 min']);
    expect(asked()).toEqual([{ alertMin: 15 }]);
    await answer('ok', settingsOf(15, 30));
    expect(values()).toEqual(['25 min', '30 min']);
    expect(asked()).toEqual([{ alertMin: 15 }, { alertMin: 25 }]);
    await answer('ok', settingsOf(25, 30));
    expect(asked()).toHaveLength(2);
    expect(values()).toEqual(['25 min', '30 min']);
  });

  it('asks for both limits together, so that no change meets another one of this page', async () => {
    const { tap, values, asked, answer, says } = await open();
    await tap(ALERT, 'more', 3);
    await tap(TAKEOVER, 'more', 2);
    expect(values()).toEqual(['25 min', '40 min']);
    await answer('ok', settingsOf(15, 30));
    expect(asked()).toEqual([
      { alertMin: 15 },
      { alertMin: 25, takeoverMin: 40 },
    ]);
    await answer('ok', settingsOf(25, 40));
    expect(values()).toEqual(['25 min', '40 min']);
    expect(says()).toBe('');
  });

  it('follows another screen, and shows what the hub has after an answer', async () => {
    const { hub, settle, tap, values, answer } = await open();
    hub.settings.set(settingsOf(10, 45));
    await settle();
    expect(values()).toEqual(['10 min', '45 min']);
    await tap(ALERT, 'more');
    // Another screen was later.
    await answer('ok', settingsOf(20, 45));
    expect(values()).toEqual(['20 min', '45 min']);
  });

  it.each<[ChangeResult, RegExp]>([
    [
      'crossed',
      /^Not changed\. The other limit was changed on another screen\.$/,
    ],
    ['failed', /could not save this\. Its log says why\.$/],
    ['no-answer', /^The hub did not answer\./],
    ['not-signed-in', /^$/],
  ])(
    'after "%s" shows what the hub has, drops what waited, and says why',
    async (result, sentence) => {
      const { tap, values, asked, answer, says } = await open();
      await tap(ALERT, 'more', 2);
      await tap(TAKEOVER, 'more');
      expect(says()).toBe('');
      await answer(result);
      expect(values()).toEqual(['10 min', '30 min']);
      expect(asked()).toHaveLength(1);
      expect(says()).toMatch(sentence);
      // It goes with the next press, which is a new request.
      await tap(TAKEOVER, 'more');
      expect(says()).toBe('');
      expect(asked()[1]).toEqual({ takeoverMin: 35 });
    }
  );

  it('sends what was chosen also when it is left before the answer', async () => {
    const { tap, asked, answer, router } = await open();
    await tap(ALERT, 'more', 2);
    await router.navigateByUrl('/');
    await answer('ok', settingsOf(15, 30));
    expect(asked()).toEqual([{ alertMin: 15 }, { alertMin: 20 }]);
  });
});

describe('a button at its end', () => {
  it('does nothing, looks so, and keeps the focus', async () => {
    const { tap, asked, button, isOff, answer } = await open(
      settingsOf(20, 30)
    );
    button(ALERT, 'more').focus();
    await tap(ALERT, 'more');
    await answer('ok', settingsOf(25, 30));
    expect(isOff(ALERT, 'more')).toBe(true);
    expect(isOff(TAKEOVER, 'less')).toBe(true);
    expect(isOff(ALERT, 'less')).toBe(false);
    await tap(ALERT, 'more');
    await tap(TAKEOVER, 'less');
    expect(asked()).toHaveLength(1);
    expect(document.activeElement).toBe(button(ALERT, 'more'));
  });

  it('says for how much it is, also from a limit between two steps', async () => {
    const { button, tap, asked } = await open(settingsOf(6, 30));
    expect(button(ALERT, 'less').getAttribute('aria-label')).toBe(
      '1 minute less'
    );
    expect(button(ALERT, 'more').getAttribute('aria-label')).toBe(
      '4 minutes more'
    );
    await tap(ALERT, 'more');
    expect(asked()).toEqual([{ alertMin: 10 }]);
  });
});

describe('while the hub does not answer', () => {
  it('nothing can be changed, and the section says so until it is back', async () => {
    const { hub, settle, tap, values, asked, isOff, says } = await open();
    hub.state.set(SILENT);
    await settle();
    for (const name of [ALERT, TAKEOVER])
      for (const which of ['less', 'more'] as const) {
        expect(isOff(name, which)).toBe(true);
        await tap(name, which);
      }
    expect(asked()).toEqual([]);
    expect(values()).toEqual(['10 min', '30 min']);
    expect(says()).toBe(
      'The hub does not answer. The limits can be changed when it is back.'
    );
    hub.state.set(SIGNED_IN);
    await settle();
    expect(says()).toBe('');
    await tap(ALERT, 'more');
    expect(asked()).toEqual([{ alertMin: 15 }]);
  });

  it('what it said about the last change goes', async () => {
    const { hub, settle, tap, answer, says } = await open();
    await tap(ALERT, 'more');
    await answer('no-answer');
    for (const state of [SILENT, SIGNED_IN]) {
      hub.state.set(state);
      await settle();
    }
    expect(says()).toBe('');
  });
});

describe('without the limits of a hub', () => {
  it('there are no rows, and the page says why', async () => {
    const { page, says } = await open(null, {
      is: 'not-signed-in',
      wasBefore: false,
    });
    expect(page.querySelector('mc-stepper')).toBeNull();
    expect(says()).toBe('Not signed in. Run mctl hub open in a terminal.');
  });

  it('and with a hub that was never heard, that one does not answer', async () => {
    const { page, says } = await open(null, SILENT);
    expect(page.querySelector('mc-stepper')).toBeNull();
    expect(says()).toContain('The hub does not answer.');
  });
});
