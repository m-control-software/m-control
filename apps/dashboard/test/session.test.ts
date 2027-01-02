import {
  type AgentSession,
  type ConversationCall,
  type ConversationEntry,
  SessionActed,
} from '@m-control/contracts';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Acted } from '../src/hub/act-on-session';
import type { HubState } from '../src/hub/hub';
import { Now } from '../src/now';
import { MORE, WHY, actedWords } from '../src/session/words';
import { entriesFrom } from './entries';
import { sessionOf } from './fake-hub';
import { SIGNED_IN, conversationOf, openPage, textOf } from './page';

/** An open session: what the view shows, what it never does, and how it closes. */

const NOW = Date.parse('2026-12-30T14:32:00Z');
const MIN = 60_000;
const ago = (min: number) => new Date(NOW - min * MIN).toISOString();
const SILENT: HubState = { is: 'silent' };

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  // jsdom scrolls nothing.
  Element.prototype.scrollTo ??= () => undefined;
});
afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const gantry = (more: Partial<AgentSession> = {}) =>
  sessionOf(1, {
    project: 'gantry',
    title: 'Move the build to workspaces',
    branch: 'chore/workspaces',
    status: 'awaiting-input',
    statusSince: ago(8),
    ...more,
  });
const QUESTION = {
  heading: 'Lockfile',
  text: 'The old lockfile is still used. Keep it?',
  choices: [
    { label: 'Keep it', description: 'The script goes on as it is.' },
    { label: 'Delete it', description: 'I change the script.' },
  ],
};

async function open(
  entries: readonly ConversationEntry[],
  session = gantry(),
  others: AgentSession[] = [],
  size: [number, number] = [2560, 720]
) {
  const opened = await openPage({ state: SIGNED_IN, size });
  const { hub, page, settle } = opened;
  hub.heard.set(NOW);
  hub.sessions.set([session, ...others]);
  const conversation = conversationOf(entries);
  hub.openConversation.mockReturnValueOnce(conversation);
  await settle();
  page.querySelector<HTMLElement>('mc-tile')!.click();
  await settle();
  const all = (selector: string) =>
    [...page.querySelectorAll(selector)].map((one) => textOf(one));
  return {
    ...opened,
    conversation,
    all,
    view: () => page.querySelector<HTMLElement>('mc-session'),
    button: (name: string) =>
      [...page.querySelectorAll<HTMLElement>('mc-session button')].find(
        (one) => textOf(one) === name
      ),
    async tap(name: string) {
      [...page.querySelectorAll<HTMLElement>('mc-session button')]
        .find((one) => textOf(one) === name)!
        .click();
      await settle();
    },
    async change(more: Partial<AgentSession>) {
      hub.sessions.set([{ ...session, ...more }, ...others]);
      await settle();
    },
  };
}

describe('one tap', () => {
  it('shows the prompt, the steps, the last words and the question with its choices', async () => {
    const make = entriesFrom();
    const { all, page } = await open([
      make.prompt(),
      ...make.did('read', 'package.json'),
      make.answer('It builds.\n\nOne thing is `open`.'),
      make.ask(QUESTION),
    ]);
    expect(all('.session-step')).toEqual([
      'You asked: “Move the build to workspaces, keep the scripts.”',
      'Read package.json.',
    ]);
    expect(all('.message p')).toEqual(['It builds.', 'One thing is open.']);
    const lit = page.querySelector('.session [data-surface="need"]')!;
    expect(textOf(lit)).toContain('Needs an answer.');
    for (const { label, description } of QUESTION.choices) {
      expect(textOf(lit)).toContain(label);
      expect(textOf(lit)).toContain(description);
    }
    expect(textOf(lit)).toContain('Lockfile');
    expect(lit.querySelector('button')).toBeNull();
  });

  it('shows the names in full, who it is, where it runs, and the status with its time', async () => {
    const branch = `feature/${'very-long-'.repeat(8)}name`;
    const { textOf: text } = await open(
      [],
      gantry({ branch, profile: 'work' })
    );
    expect(text('.session-names')).toContain(branch);
    expect(text('.session-names')).toContain('gantry');
    expect(text('.session-names')).toContain('Claude · work · Terminal');
    expect(text('.session-status')).toContain('Needs an answer');
    expect(text('.session-status')).toContain('8 min');
  });

  it('says where to answer, and the files of the turn, with a button for the window and one for the folder', async () => {
    const make = entriesFrom();
    const { all } = await open([
      make.prompt(),
      ...Array.from({ length: 8 }, (_, i) =>
        make.did('edit', `src/${i}.ts`)
      ).flat(),
    ]);
    expect(all('.session-side h3')).toEqual([
      'Answer in the terminal',
      'Files of this turn',
    ]);
    expect(all('.session-side li')).toEqual([
      ...Array.from({ length: 6 }, (_, i) => `src/${i}.ts`),
      'and 2 more',
    ]);
    expect(all('.session-side button')).toEqual([
      'Show the terminal',
      'Open the folder',
    ]);
  });
});

describe('what is lit', () => {
  const lit = (page: HTMLElement) =>
    [...page.querySelectorAll('mc-session [data-surface]')].map((one) =>
      textOf(one)
    );

  it('a permission without an open call: who shows for what, and no call', async () => {
    const make = entriesFrom();
    const { page } = await open(
      [make.prompt(), ...make.did('run', 'npm test')],
      gantry({ status: 'awaiting-permission' })
    );
    expect(lit(page)).toEqual([
      expect.stringContaining('Needs permission.The terminal shows for what.'),
    ]);
    expect(page.textContent).not.toContain(MORE.open);
  });

  it('a permission with open calls: each of them whole, and none of them lit', async () => {
    const make = entriesFrom();
    const command = '# clean up\nrm -r build\nnpm run build';
    const calls: ConversationCall[] = [
      make.run(command),
      make.call('edit', 'src/a.ts'),
      make.call('plan', 'x', { whole: '## First\n\nThen **more**.' }),
    ];
    const { page, all } = await open(
      [make.prompt(), ...calls],
      gantry({ status: 'awaiting-permission' })
    );
    expect(lit(page)).toHaveLength(1);
    expect(lit(page)[0]).not.toContain('rm -r');
    expect(page.querySelector('.session-call pre')!.textContent).toBe(command);
    expect(all('.session-call > p')).toEqual([
      'Run a command',
      'Edit: src/a.ts',
      'Go on with this plan',
    ]);
    expect(page.querySelector('.session-call [role=heading]')).not.toBeNull();
    expect(page.textContent).not.toMatch(/probably/i);
  });

  it('a question that is not in the log', async () => {
    const make = entriesFrom();
    const { page } = await open([make.prompt(), ...make.did('read', 'a')]);
    expect(lit(page)).toEqual([
      expect.stringContaining(
        'Needs an answer.The terminal shows the question.'
      ),
    ]);
  });

  it('nothing while it works, and it says that there is no answer yet', async () => {
    const make = entriesFrom();
    const { page } = await open(
      [make.prompt(), make.run('npm test')],
      gantry({ status: 'working' })
    );
    expect(lit(page)).toEqual([]);
    expect(page.textContent).toContain('Running npm test. No result yet.');
    expect(page.textContent).toContain(MORE.noAnswer);
  });
});

describe('the whole conversation', () => {
  it('has every text and says what is left out, and the way back to the steps', async () => {
    const make = entriesFrom();
    const { tap, all, page } = await open([
      make.prompt('First.'),
      make.answer('Yes.'),
      ...make.did('read', 'a'),
      make.prompt('Second.'),
      make.note('too-large'),
    ]);
    expect(all('.message')).toEqual([]);
    await tap('Conversation');
    expect(all('.message')).toEqual(['First.', 'Yes.', 'Second.']);
    expect(all('.session-step')).toEqual([
      'Read a.',
      'A part here is too large to show.',
    ]);
    expect(page.textContent).toContain(MORE.left);
    expect(page.textContent).toContain(MORE.begins);
    await tap('Steps');
    expect(all('.session-step')[0]).toContain('You asked');
  });

  it('asks for earlier ones until the beginning', async () => {
    const make = entriesFrom();
    const { tap, button, conversation, page, settle } = await open([
      make.prompt(),
    ]);
    conversation.hasOlder.set(true);
    await tap('Conversation');
    expect(page.textContent).not.toContain(MORE.begins);
    await tap('Show earlier');
    expect(conversation.askOlder).toHaveBeenCalledOnce();
    conversation.isAskingOlder.set(true);
    await settle();
    expect(button('Show earlier')!.getAttribute('aria-disabled')).toBe('true');
    conversation.isAskingOlder.set(false);
    conversation.hasOlder.set(false);
    await settle();
    expect(button('Show earlier')).toBeUndefined();
  });

  it('the steps say when they do not begin with a prompt', async () => {
    const make = entriesFrom();
    const { button, conversation, page, settle } = await open(
      make.did('read', 'a')
    );
    expect(page.textContent).not.toContain(MORE.earlier);
    conversation.hasOlder.set(true);
    await settle();
    expect(page.textContent).toContain(MORE.earlier);
    expect(button('Show earlier')).toBeDefined();
  });

  it('a text of another day says which one', async () => {
    const { all } = await open([
      entriesFrom('2026-12-29T10:00:00.000Z').prompt(),
      ...entriesFrom('2026-12-30T10:00:00.000Z').did('read', 'a'),
    ]);
    expect(all('.session-day')).toEqual(['29 December', '30 December']);
  });
});

describe('when there is no conversation', () => {
  it.each(
    Object.entries(WHY).filter(([why]) => why !== 'silent' && why !== 'gone')
  )('%s', async (why, sentence) => {
    const { conversation, settle, textOf: text } = await open([]);
    conversation.why.set(why as 'fault');
    await settle();
    expect(text('.session-scroll')).toContain(sentence);
    expect(text('.session-names')).toContain('gantry');
  });

  it('a log in which nobody has said anything is none yet', async () => {
    const { conversation, settle, textOf: text } = await open([]);
    conversation.why.set(null);
    await settle();
    expect(text('.session-main')).toContain(WHY['not-yet']);
  });

  // The newest part of a log can be all blank lines, or the thinking of the agent.
  it('nothing in the newest part, and older ones: it says so, and asks for them', async () => {
    const opened = await open([]);
    const { conversation, settle, button, tap, page, textOf: text } = opened;
    conversation.why.set(null);
    conversation.hasOlder.set(true);
    await settle();
    expect(text('.session-why')).toBe(MORE.nothing);
    expect(page.textContent).not.toContain(WHY['not-yet']);
    await tap('Show earlier');
    expect(conversation.askOlder).toHaveBeenCalledOnce();
    conversation.isAskingOlder.set(true);
    await settle();
    expect(text('.session-why')).toBe(WHY.reading);
    expect(button('Show earlier')!.getAttribute('aria-disabled')).toBe('true');
    await tap('Conversation');
    expect(page.textContent).not.toContain(MORE.begins);
    expect(button('Show earlier')).toBeDefined();
    conversation.isAskingOlder.set(false);
    conversation.hasOlder.set(false);
    await settle();
    expect(text('.session-why')).toBe(WHY['not-yet']);
    expect(button('Show earlier')).toBeUndefined();
  });

  it('a fault later keeps the text, and is said above it', async () => {
    const make = entriesFrom();
    const {
      conversation,
      settle,
      textOf: text,
    } = await open([make.prompt('Go.')]);
    conversation.why.set('fault');
    await settle();
    expect(text('.session-says')).toBe(WHY.fault);
    expect(text('.session-main')).toContain('Go.');
  });
});

describe('the session and the hub go', () => {
  it('taken off the board: nothing of it stays, not even its name', async () => {
    const make = entriesFrom();
    const { conversation, hub, settle, view, all } = await open([
      make.prompt('Go.'),
    ]);
    conversation.entries.set([]);
    conversation.why.set('gone');
    hub.sessions.set([]);
    await settle();
    expect(textOf(view())).toContain(WHY.gone);
    expect(textOf(view())).not.toMatch(/gantry|workspaces|Go\./);
    expect(all('mc-session button')).toEqual(['Close']);
  });

  it('ended: the text stays, and the head says so', async () => {
    const make = entriesFrom();
    const { change, textOf: text } = await open([make.prompt('Go.')]);
    await change({ status: 'ended' });
    expect(text('.session-status')).toContain('Ended');
    expect(text('.session-side')).toContain('It ran in the terminal');
    expect(text('.session-main')).toContain('Go.');
  });

  it('the hub does not answer: since when, nothing lit, and the text stays', async () => {
    const make = entriesFrom();
    const {
      hub,
      settle,
      page,
      textOf: text,
    } = await open([make.prompt(), make.answer('Well.'), make.ask(QUESTION)]);
    hub.heard.set(NOW - 3 * MIN);
    hub.state.set(SILENT);
    await settle();
    expect(text('.session-says')).toMatch(
      /^The hub has not answered since \d\d:\d\d\.$/
    );
    expect(text('.session-status')).toContain('No reading');
    expect(text('.session-status')).toContain('Last seen: needs an answer');
    expect(page.querySelector('mc-session [data-surface]')).toBeNull();
    expect(text('.session-main')).toContain('Well.');
    expect(text('.session-main')).toContain(QUESTION.text);
  });

  it('this browser is out: the view closes', async () => {
    const { hub, settle, view, conversation } = await open([]);
    hub.state.set({ is: 'not-signed-in', wasBefore: true });
    await settle();
    expect(view()).toBeNull();
    expect(conversation.close).toHaveBeenCalled();
  });
});

it('a second that goes by touches no scrolling: it would stop the one under way', async () => {
  const make = entriesFrom();
  const { page, settle, change } = await open([
    make.prompt(),
    make.answer('x'),
  ]);
  const scroll = page.querySelector('.session-scroll')!;
  const set = vi.fn();
  Object.defineProperty(scroll, 'scrollTop', { get: () => 0, set });
  // Somebody reads further up.
  Object.defineProperty(scroll, 'scrollHeight', { value: 5000 });
  scroll.dispatchEvent(new Event('scroll'));
  await settle();
  set.mockClear();
  for (let s = 1; s <= 3; s++) {
    vi.setSystemTime(NOW + s * 1000);
    TestBed.inject(Now).read();
    await settle();
  }
  await change({ readAt: ago(0) });
  expect(set).not.toHaveBeenCalled();
});

describe('the reader is at the end', () => {
  /** Every place where the view puts the text. */
  const atEnd = async () => {
    const make = entriesFrom();
    const start = [make.prompt(), make.answer('Well.')];
    const opened = await open(start, gantry({ status: 'working' }));
    const scroll = opened.page.querySelector('.session-scroll')!;
    const puts: number[] = [];
    let top = 4900;
    Object.defineProperties(scroll, {
      scrollTop: {
        get: () => top,
        set: (at: number) => puts.push((top = Math.min(at, 4900))),
      },
      scrollHeight: { value: 5000 },
      clientHeight: { value: 100 },
    });
    scroll.dispatchEvent(new Event('scroll'));
    // What moved the text on the way here is over.
    await new Promise((done) => setTimeout(done, 350));
    puts.length = 0;
    return {
      ...opened,
      puts,
      says: async (words: string) => {
        opened.conversation.entries.update((all) => [
          ...all,
          make.answer(words),
        ]);
        await opened.settle();
      },
      goTo(at: number) {
        top = at;
        scroll.dispatchEvent(new Event('scroll'));
      },
      press: (key: string) =>
        scroll.dispatchEvent(new KeyboardEvent('keydown', { key })),
      still: async () => {
        await new Promise((done) => setTimeout(done, 350));
        await opened.settle();
      },
    };
  };

  it('a second that passes moves nothing', async () => {
    const { puts, settle } = await atEnd();
    for (let s = 1; s <= 3; s++) {
      vi.setSystemTime(NOW + s * 1000 + s);
      TestBed.inject(Now).read();
      await settle();
    }
    expect(puts).toEqual([]);
  });

  it('what comes is on the screen at once', async () => {
    const { puts, says } = await atEnd();
    await says('More.');
    expect(puts).toEqual([4900]);
  });

  it('what comes while he leaves it does not stop him, and is below', async () => {
    const { puts, says, press, goTo, still, view } = await atEnd();
    press('Home');
    await says('More.');
    goTo(2000);
    goTo(0);
    await still();
    expect(puts).toEqual([]);
    expect(textOf(view())).toContain('New below');
  });

  it('a touch that moves nothing: the end is there again when it is over', async () => {
    const { puts, says, page, still, view } = await atEnd();
    page
      .querySelector('.session-scroll')!
      .dispatchEvent(new Event('pointerdown'));
    await says('More.');
    expect(puts).toEqual([]);
    await still();
    expect(puts).toEqual([4900]);
    expect(textOf(view())).not.toContain('New below');
  });
});

describe('closing', () => {
  it('the button closes it, drops the text, and gives the focus back to the tile', async () => {
    const { tap, view, conversation, page } = await open([]);
    expect(page.querySelector('.under')!.hasAttribute('inert')).toBe(true);
    await tap('Close');
    expect(view()).toBeNull();
    expect(conversation.close).toHaveBeenCalled();
    expect(document.activeElement).toBe(page.querySelector('mc-tile'));
    expect(page.querySelector('.under')!.hasAttribute('inert')).toBe(false);
  });

  it('Esc leaves the whole window first, and then the session', async () => {
    const { tap, press, view, page } = await open([]);
    await tap('Whole window');
    const shell = page.querySelector('mc-shell')!;
    expect(shell.classList).toContain('is-filled');
    await press('Escape');
    expect(shell.classList).not.toContain('is-filled');
    expect(view()).not.toBeNull();
    await press('Escape');
    expect(view()).toBeNull();
    expect(document.activeElement).toBe(page.querySelector('mc-tile'));
  });

  it('a notice that is open takes Esc first', async () => {
    const { hub, settle, press, view, page } = await open([]);
    hub.notices.set(['store-replaced']);
    await settle();
    page.querySelector<HTMLElement>('.notice-row')!.click();
    await settle();
    expect(page.querySelector('mc-session-open')!.hasAttribute('inert')).toBe(
      true
    );
    await press('Escape');
    expect(page.querySelector('[role=dialog]')).toBeNull();
    expect(view()).not.toBeNull();
  });

  it('a tile that is gone: the focus is on the one that has its spot', async () => {
    const other = sessionOf(2, { project: 'moss' });
    const { hub, settle, tap, page, conversation } = await open([], gantry(), [
      other,
    ]);
    conversation.why.set('gone');
    hub.sessions.set([other]);
    await settle();
    await tap('Close');
    expect(document.activeElement).toBe(page.querySelector('mc-tile'));
  });

  it('another place closes it', async () => {
    const { router, settle, view } = await open([]);
    await router.navigateByUrl('/settings/about');
    await settle();
    expect(view()).toBeNull();
  });

  it('the address says nothing of it', async () => {
    await open([]);
    expect(location.href).not.toContain(gantry().id);
    expect(history.state ?? '').not.toContain?.(gantry().id);
  });
});

describe('the lane', () => {
  const tidepool = sessionOf(2, {
    project: 'tidepool',
    status: 'awaiting-permission',
    statusSince: ago(60),
  });
  const rows = (page: HTMLElement) =>
    [...page.querySelectorAll('.waits-row')].map((one) =>
      one.getAttribute('aria-label')
    );

  it('names each wait, the oldest first, also while a session is open', async () => {
    const working = gantry({ status: 'working' });
    const { page, hub, settle } = await open([], working, [tidepool]);
    expect(rows(page)).toEqual([
      'tidepool, Needs permission, Terminal, 1 h 00',
    ]);
    hub.sessions.set([gantry({ statusSince: ago(0.1) }), tidepool]);
    await settle();
    expect(rows(page)).toEqual([
      'tidepool, Needs permission, Terminal, 1 h 00',
      'gantry, Needs an answer, Terminal, 6 s',
    ]);
    expect(page.querySelector('[aria-current=true]')?.textContent).toContain(
      'gantry'
    );
  });

  it('a row opens its session, in the place of the one before', async () => {
    const { page, hub, settle, conversation } = await open([], gantry(), [
      tidepool,
    ]);
    page.querySelector<HTMLElement>('.waits-row')!.click();
    await settle();
    expect(hub.openConversation).toHaveBeenLastCalledWith(tidepool.id);
    expect(textOf(page.querySelector('.session-names'))).toContain('tidepool');
    expect(page.querySelectorAll('mc-session')).toHaveLength(1);
    expect(conversation.close).toHaveBeenCalled();
  });

  it('has as many rows as fit, and the newest wait always has one', async () => {
    const waiting = (n: number) =>
      sessionOf(n, {
        project: `p${n}`,
        status: 'awaiting-input',
        statusSince: ago(100 - n),
      });
    const nine = Array.from({ length: 9 }, (_, i) => waiting(i + 2));
    const { page, layout, settle, hub } = await open(
      [],
      gantry({ status: 'working' }),
      nine.slice(0, 8)
    );
    layout.sizes.waits = 60;
    layout.resized();
    await settle();
    const names = () => rows(page).map((one) => one!.split(',')[0]);
    expect(names()).toEqual(['p2', 'p3', 'p4', 'p9']);
    expect(textOf(page.querySelector('.waits-more'))).toBe('and 4 more wait');
    hub.sessions.update((all) => [...all, nine[8]]);
    await settle();
    expect(names()).toEqual(['p2', 'p3', 'p4', 'p10']);
    expect(textOf(page.querySelector('.waits-more'))).toBe('and 5 more wait');

    layout.sizes.waits = 20;
    layout.resized();
    await settle();
    expect(rows(page)).toEqual([]);
    expect(
      [...page.querySelectorAll('mc-wait-list .line-wait')].map((one) =>
        textOf(one)
      )
    ).toEqual([
      expect.stringMatching(/^p10Newest of 9 · /),
      expect.stringMatching(/^p2Oldest of 9 · /),
    ]);
    expect(page.querySelector('mc-lane-needs')).toBeNull();

    layout.sizes.waits = 1000;
    layout.resized();
    await settle();
    expect(rows(page)).toHaveLength(9);
    expect(page.querySelector('mc-lane-needs')).not.toBeNull();
  });
});

describe('the whole window', () => {
  it('has no right column: the head has who it is, and the files end the steps', async () => {
    const make = entriesFrom();
    const { tap, all, page } = await open([
      make.prompt(),
      ...make.did('edit', 'a.ts'),
      make.answer('Done.'),
      make.ask(QUESTION),
    ]);
    expect(page.querySelector('.session-files')).toBeNull();
    await tap('Whole window');
    expect(page.querySelector('.session-side')).toBeNull();
    expect(all('.session-row > :last-child').slice(0, 4)).toEqual([
      expect.stringContaining('You asked'),
      'Edited a.ts.',
      'Files of this turn: a.ts',
      'Done.',
    ]);
    expect(all('.session-wait')).toEqual([
      'Needs an answer.Answer in the terminal.',
    ]);
    await tap('Conversation');
    expect(page.querySelector('.session-files')).toBeNull();
    await tap('Lane');
    expect(page.querySelector('.session-side')).not.toBeNull();
  });

  const waits = (page: HTMLElement) =>
    [...page.querySelectorAll('.session .line-wait')].map((one) =>
      one.getAttribute('aria-label')
    );
  const working = gantry({ status: 'working' });
  const old = sessionOf(2, {
    project: 'tidepool',
    status: 'awaiting-input',
    statusSince: ago(60),
  });

  it('names the newest wait and the oldest, and a tap opens it there', async () => {
    const {
      tap,
      page,
      hub,
      settle,
      textOf: text,
    } = await open([], working, [old]);
    await tap('Whole window');
    expect(text('.line-head')).toContain('1');
    expect(waits(page)).toEqual([
      'tidepool, Needs an answer, Terminal, 1 h 00',
    ]);
    const moss = sessionOf(3, {
      project: 'moss',
      status: 'awaiting-permission',
      statusSince: ago(0),
    });
    hub.sessions.update((all) => [...all, moss]);
    await settle();
    expect(text('.line-head')).toContain('2');
    expect(waits(page)).toEqual([
      'moss, Needs permission, Terminal, 1 s',
      'tidepool, Needs an answer, Terminal, 1 h 00',
    ]);
    page.querySelector<HTMLElement>('.session .line-wait')!.click();
    await settle();
    expect(text('.session-names')).toContain('moss');
    expect(page.querySelector('mc-shell')!.classList).toContain('is-filled');
  });

  it('is calm in the words of the lane, and not lit, when nothing waits', async () => {
    const { tap, page, textOf: text } = await open([], working);
    await tap('Whole window');
    expect(text('.line-head')).toBe(
      'Nothing needs you 1 working. 1 of 1 read clearly.'
    );
    expect(page.querySelector('mc-wait-line [data-surface]')).toBeNull();
  });

  it('cannot tell while the hub does not answer', async () => {
    const {
      tap,
      page,
      hub,
      settle,
      textOf: text,
    } = await open([], working, [old]);
    await tap('Whole window');
    hub.state.set(SILENT);
    await settle();
    expect(text('.line-head')).toBe('Can’t tell');
    expect(waits(page)).toEqual([]);
  });

  it.each([
    [[2560, 720], 1],
    [[1920, 1080], 0],
  ] as const)(
    'says that it is a demo at %o, where no bar says it',
    async ([width, height], count) => {
      const { tap, page, hub, settle } = await open(
        [],
        working,
        [],
        [width, height]
      );
      await tap('Whole window');
      expect(page.querySelector('mc-wait-line .demo-label')).toBeNull();
      hub.isDemo.set(true);
      await settle();
      expect(page.querySelectorAll('mc-wait-line .demo-label')).toHaveLength(
        count
      );
    }
  );
});

describe('a text that wants to be more than text', () => {
  it('makes no element that it names, and no control', async () => {
    const make = entriesFrom();
    const { page, tap } = await open([
      make.prompt('<b>Hi</b>'),
      make.answer(
        [
          '<script>alert(1)</script>',
          '<img src=x onerror=alert(1)>',
          '[Close](javascript:alert(1))',
          '![x](https://example.com/x.png)',
          '<button>Approve</button>',
        ].join('\n\n')
      ),
    ]);
    await tap('Conversation');
    const messages = [...page.querySelectorAll('mc-message')];
    expect(messages).toHaveLength(2);
    for (const one of messages)
      expect(one.querySelector('script, img, a, button, b, iframe')).toBeNull();
    expect(messages[1].textContent).toContain('<img src=x onerror=alert(1)>');
    expect(messages[1].textContent).toContain('Close (javascript:alert(1))');
  });

  it('each form is an element of the page, and no blank gets in', async () => {
    const make = entriesFrom();
    const { page } = await open([
      make.prompt(),
      make.answer(
        '# A\n\na **b *c*** `d`\ne\n\n1. x\n   - y\n\n```\n 1\n\t2\n```\n\n> q\n\n|h|\n|-|\n|**i**|\n\n---'
      ),
    ]);
    const message = page.querySelector('mc-message')!;
    const texts = (selector: string) =>
      [...message.querySelectorAll(selector)].map((one) => one.textContent);
    expect(texts('[role=heading]')).toEqual(['A']);
    expect(texts(':scope > p:not([role])')).toEqual(['a b c d\ne']);
    expect(texts('strong')).toEqual(['b c', 'i']);
    expect(texts('em')).toEqual(['c']);
    expect(texts('code')).toEqual(['d']);
    expect(texts('ol > li > p')).toEqual(['x']);
    expect(texts('ol ul p')).toEqual(['y']);
    expect(texts('pre')).toEqual([' 1\n\t2']);
    expect(texts('blockquote')).toEqual(['q']);
    expect(texts('th, td')).toEqual(['h', 'i']);
    expect(message.querySelector('hr')).not.toBeNull();
  });

  it('says how much of it is missing', async () => {
    const make = entriesFrom();
    const { all } = await open([
      make.prompt(),
      make.said('agent', 'Long.', { cut: 1200 }),
    ]);
    expect(all('.message-cut')).toEqual([
      'The end is missing: 1,200 more characters.',
    ]);
  });
});

describe('the two buttons', () => {
  /** The hub answers the oldest request, and the page has drawn it. */
  async function answer(
    { acts }: Pick<Awaited<ReturnType<typeof open>>['hub'], 'acts'>,
    acted: Acted,
    settle: () => Promise<unknown>
  ) {
    acts.shift()!(acted);
    await new Promise((resolve) => setTimeout(resolve));
    await settle();
  }

  const view = (more: Partial<AgentSession> = {}) => open([], gantry(more));
  const isOff = (button: HTMLElement | undefined) =>
    button?.getAttribute('aria-disabled') === 'true';

  it.each([
    ['terminal', 'Show the terminal'],
    ['vscode', 'Show VS Code'],
    ['desktop', 'Show the Claude app'],
    [null, 'Show its window'],
  ] as const)('of a session in %s: "%s"', async (surface, name) => {
    const { hub, tap, button } = await view({ surface });
    expect(button('Open the folder')).toBeDefined();
    await tap(name);
    expect(hub.showSession.mock.calls).toEqual([[gantry().id]]);
    expect(hub.openFolder).not.toHaveBeenCalled();
  });

  it('send one request for two taps, and say what they wait for', async () => {
    const { hub, tap, button, all, settle } = await view();
    await tap('Open the folder');
    await tap('Open the folder');
    await tap('Show the terminal');
    expect(hub.openFolder.mock.calls).toEqual([[gantry().id]]);
    expect(hub.showSession).not.toHaveBeenCalled();
    expect(all('.session-acted')).toEqual(['Opening the folder.']);
    for (const name of ['Show the terminal', 'Open the folder'])
      expect(isOff(button(name))).toBe(true);
    await answer(hub, { outcome: 'shown', program: 'file-manager' }, settle);
    expect(all('.session-acted')).toEqual(['Explorer is in front.']);
    await tap('Show the terminal');
    expect(hub.showSession).toHaveBeenCalledTimes(1);
    expect(all('.session-acted')).toEqual(['Looking for the window.']);
  });

  it('keep the focus while they wait', async () => {
    const { hub, button, settle } = await view();
    const show = button('Show the terminal')!;
    show.focus();
    show.click();
    await settle();
    await answer(hub, { outcome: 'behind', program: 'vscode' }, settle);
    expect(document.activeElement).toBe(show);
  });

  it('tell a screen reader what came of it, in a place that was there before', async () => {
    const { hub, page, tap, settle } = await view();
    const place = page.querySelector('.session-side [role="status"]')!;
    expect(textOf(place)).toMatch(/^m-control only watches this session/);
    await tap('Show the terminal');
    await answer(
      hub,
      { outcome: 'shown', program: 'windows-terminal' },
      settle
    );
    expect(place.isConnected).toBe(true);
    expect(textOf(place)).toBe(
      'Windows Terminal is in front: the window that you used last. m-control cannot choose the tab: look for gantry.'
    );
  });

  it('are in the one row of the whole window on the strip, with short names that a screen reader says in full', async () => {
    const { hub, page, all, tap, settle } = await view();
    await tap('Whole window');
    const buttons = () => [
      ...page.querySelectorAll<HTMLElement>('.session-acts button'),
    ];
    expect(
      buttons().map((one) => [textOf(one), one.getAttribute('aria-label')])
    ).toEqual([
      ['Terminal', 'Show the terminal'],
      ['Folder', 'Open the folder'],
    ]);
    const told = page.querySelector('.session-told[role="status"]')!;
    expect(textOf(told)).toBe('');
    await tap('Terminal');
    expect(textOf(told)).toBe('Looking for the window.');
    await answer(hub, { outcome: 'not-found', program: null }, settle);
    expect(textOf(told)).toMatch(/^m-control found no window for this/);
    expect(page.querySelector('.session.is-told')).not.toBeNull();
    expect(textOf(page.querySelector('.session-says'))).toBe('');

    // The names of the session are back after a while, and beside the lane the sentence stays.
    vi.setSystemTime(NOW + 15_000);
    TestBed.inject(Now).read();
    await settle();
    expect(textOf(told)).toBe('');
    expect(page.querySelector('.session.is-told')).toBeNull();
    await tap('Lane');
    expect(all('.session-side .session-acted')[0]).toMatch(/^m-control found/);
  });

  it('have their whole names in the head on a desktop, and the sentence below it', async () => {
    const { hub, page, all, tap, settle } = await open(
      [],
      gantry(),
      [],
      [1920, 1080]
    );
    await tap('Whole window');
    expect(all('.session-head .session-acts button')).toEqual([
      'Show the terminal',
      'Open the folder',
    ]);
    await tap('Show the terminal');
    await answer(hub, { outcome: 'behind', program: 'vscode' }, settle);
    expect(textOf(page.querySelector('.session-says'))).toBe(
      'Windows kept VS Code behind. Its button in the taskbar flashes.'
    );
    expect(page.querySelector('.session-told')).toBeNull();
  });

  it('do nothing for a session that has ended, and while the hub does not answer', async () => {
    const { hub, change, tap, button, settle } = await view();
    const isNothing = async () => {
      for (const name of ['Show the terminal', 'Open the folder']) {
        expect(isOff(button(name))).toBe(true);
        await tap(name);
      }
      expect(hub.acts).toEqual([]);
    };
    hub.state.set(SILENT);
    await settle();
    await isNothing();
    hub.state.set(SIGNED_IN);
    await change({ status: 'ended' });
    await isNothing();
  });
});

describe('what came of a tap', () => {
  const OUTCOMES = [
    ...SessionActed.shape.outcome.options,
    ...(['unknown', 'not-allowed', 'fault'] as const),
  ];
  const PROGRAMS = [...SessionActed.shape.program.unwrap().options, null];

  it('has a sentence for each word and program, and only one word says "in front"', () => {
    for (const outcome of OUTCOMES)
      for (const program of PROGRAMS)
        for (const project of ['gantry', null]) {
          const says = actedWords({ outcome, program }, project);
          expect(says).toMatch(/^[A-Zm].+\.$/);
          expect(says).not.toMatch(/undefined|null/);
          expect(says.includes('in front')).toBe(outcome === 'shown');
        }
  });

  it('does not say that it failed when no answer came in time', () => {
    const says = actedWords({ outcome: 'late', program: null }, 'gantry');
    expect(says).toMatch(/^No answer came in time\. It may have come/);
    expect(says).not.toContain('did not work');
  });

  it('names the program that stays behind, and what helps when no window was found', () => {
    expect(actedWords({ outcome: 'behind', program: 'vscode' }, 'gantry')).toBe(
      'Windows kept VS Code behind. Its button in the taskbar flashes.'
    );
    expect(actedWords({ outcome: 'not-found', program: null }, null)).toContain(
      'Open Windows Terminal first, and start Claude in it'
    );
    expect(actedWords({ outcome: 'unknown', program: null }, null)).toContain(
      'Nobody knows whether it was done'
    );
  });
});
