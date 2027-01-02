import type { AgentSession, ConversationEntry } from '@m-control/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Conversation } from '../src/hub/conversation';
import { entriesFrom } from './entries';
import { FakeBrowser, FakeHub, type Tab, sessionOf } from './fake-hub';

/** What the page asks for while a session is open, and what it keeps. By the clock of the test. */

const ONE = sessionOf(1);
let hub: FakeHub;
let browser: FakeBrowser;
let tab: Tab;
let make: ReturnType<typeof entriesFrom>;
let log: ConversationEntry[];

const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);
beforeEach(async () => {
  vi.useFakeTimers({ now: new Date('2026-12-30T14:29:00Z') });
  hub = new FakeHub();
  browser = new FakeBrowser(hub).signedIn();
  hub.sessions = [ONE, sessionOf(2)];
  make = entriesFrom();
  log = [make.prompt('Go.'), make.answer('Yes.')];
  hub.logs.set(ONE.id, log);
  tab = browser.open();
  await pass(1000);
});
afterEach(() => {
  tab.close();
  vi.useRealTimers();
});

const asked = () => hub.conversationsAsked;
/** How often it asks in this time. */
async function askedIn(ms: number) {
  const before = asked().length;
  await pass(ms);
  return asked().length - before;
}
async function open(): Promise<Conversation> {
  const one = tab.page.openConversation(ONE.id);
  await pass(20);
  return one;
}
const many = (count: number) =>
  Array.from({ length: count }, (_, i) => make.answer(`${i}`));
const put = (more: Partial<AgentSession>) => hub.put({ ...ONE, ...more });

describe('a page asks for no conversation', () => {
  it('before one is open, whatever happens on the board', async () => {
    await pass(60_000);
    put({ status: 'awaiting-input' });
    await pass(3600_000);
    expect(asked()).toEqual([]);
  });

  it('after it was closed, and has no text of it any more', async () => {
    const one = await open();
    expect(one.entries()).toEqual(log);
    one.close();
    expect(one.entries()).toEqual([]);
    put({ status: 'done' });
    expect(await askedIn(60_000)).toBe(0);
  });

  it('with an answer that comes after it was closed', async () => {
    hub.readsIn = 500;
    const one = await open();
    one.close();
    await pass(1000);
    expect(one.entries()).toEqual([]);
    expect(one.why()).toBeNull();
  });
});

describe('an open conversation', () => {
  it('says that it is read until the first answer, and is there then', async () => {
    hub.readsIn = 500;
    const one = await open();
    expect(one.why()).toBe('reading');
    await pass(500);
    expect(one.why()).toBeNull();
    expect(one.entries()).toEqual(log);
    expect(one.hasOlder()).toBe(false);
  });

  it('is asked for every two seconds, from where it was', async () => {
    const one = await open();
    expect(await askedIn(20_500)).toBe(10);
    expect(asked()[0].query).toEqual({ session: ONE.id });
    expect(asked().at(-1)!.query).toEqual({
      session: ONE.id,
      after: '00000001.2',
    });
    log.push(make.answer('More.'));
    await pass(2100);
    expect(one.entries()).toEqual(log);
  });

  it('is asked for at once when the session changes, and not when another one does', async () => {
    const one = await open();
    log.push(make.answer('More.'));
    hub.put(sessionOf(2, { status: 'done' }));
    await pass(30);
    expect(one.entries()).toHaveLength(2);
    put({ status: 'done' });
    await pass(30);
    expect(one.entries()).toHaveLength(3);
  });

  it('is asked for once more when it changed while an answer was on its way', async () => {
    hub.readsIn = 300;
    await open();
    await pass(1000);
    put({ status: 'done' });
    await pass(100);
    put({ status: 'awaiting-input' });
    const before = asked().length;
    await pass(700);
    // The one that is on its way was counted when it was asked.
    expect(asked().length - before).toBe(1);
  });

  it('has every entry once when more come than one answer has', async () => {
    const one = await open();
    log.push(...many(700));
    await pass(2100);
    expect(asked().slice(1)).toHaveLength(4);
    expect(one.entries()).toEqual(log);
  });

  it('is not asked for while the tab is hidden, and at once when it is shown', async () => {
    const one = await open();
    tab.hide();
    expect(await askedIn(60_000)).toBe(0);
    log.push(make.answer('More.'));
    tab.show();
    await pass(30);
    expect(one.entries()).toEqual(log);
  });

  it('stays while the hub does not answer, is not asked for, and goes on from where it was', async () => {
    const one = await open();
    hub.stop();
    await pass(1000);
    expect(tab.is).toBe('silent');
    expect(await askedIn(60_000)).toBe(0);
    expect(one.entries()).toEqual(log);
    log.push(make.answer('More.'));
    hub.start();
    await pass(6000);
    expect(one.entries()).toEqual(log);
    expect(asked().at(-1)!.query).toHaveProperty('after');
  });

  it('is asked for once more when the session has ended, and never again', async () => {
    const one = await open();
    log.push(make.answer('The last words.'));
    put({ status: 'ended' });
    await pass(100);
    expect(one.entries()).toEqual(log);
    expect(await askedIn(60_000)).toBe(0);
  });

  it('ends the one before', async () => {
    const one = await open();
    hub.logs.set(sessionOf(2).id, [make.prompt('Other.')]);
    const two = tab.page.openConversation(sessionOf(2).id);
    await pass(20);
    expect(one.entries()).toEqual([]);
    expect(two.entries()).toHaveLength(1);
    expect(await askedIn(10_200)).toBe(5);
  });
});

describe('what is older', () => {
  it('is asked for by itself until the last prompt is there, three times at most', async () => {
    hub.entriesPerAnswer = 10;
    log.push(...many(25));
    const one = await open();
    await pass(100);
    expect(one.entries()).toEqual(log);
    expect(one.isAskingOlder()).toBe(false);
  });

  it('is not asked for a fourth time, and then only by the reader', async () => {
    hub.entriesPerAnswer = 10;
    log.push(...many(95));
    const one = await open();
    await pass(500);
    expect(one.entries()).toHaveLength(40);
    expect(one.hasOlder()).toBe(true);
    one.askOlder();
    expect(one.isAskingOlder()).toBe(true);
    one.askOlder();
    await pass(500);
    expect(one.entries()).toEqual(log.slice(-50));
    for (let i = 0; i < 5; i++) {
      one.askOlder();
      await pass(50);
    }
    expect(one.entries()).toEqual(log);
    expect(one.hasOlder()).toBe(false);
  });

  it('can be read after the session has ended', async () => {
    hub.entriesPerAnswer = 1;
    log.unshift(make.prompt('The first one.'), make.answer('Aha.'));
    put({ status: 'ended' });
    const one = await open();
    await pass(5000);
    expect(one.entries()).toHaveLength(2);
    one.askOlder();
    await pass(50);
    expect(one.entries()).toHaveLength(3);
    expect(await askedIn(60_000)).toBe(0);
  });
});

describe('when there is nothing to read', () => {
  it('not yet: every ten seconds, and at once when the session changes', async () => {
    hub.logs.clear();
    const one = await open();
    expect(one.why()).toBe('not-yet');
    expect(await askedIn(60_200)).toBe(6);
    hub.logs.set(ONE.id, log);
    put({ status: 'working' });
    await pass(30);
    expect(one.entries()).toEqual(log);
    expect(one.why()).toBeNull();
  });

  it('not now: after 2, 4 and 8 seconds, and then every 30, whatever the session does', async () => {
    hub.readsAs = 'not-now';
    const one = await open();
    for (let i = 0; i < 3600; i++) {
      if (i % 10 === 0) put({ readAt: new Date().toISOString() });
      await pass(1000);
    }
    const gaps = asked().map(({ at }, i) => at - (asked()[i - 1]?.at ?? at));
    expect(gaps.slice(1, 6).map((ms) => Math.round(ms / 1000))).toEqual([
      2, 4, 8, 30, 30,
    ]);
    expect(asked().length).toBeLessThan(125);
    expect(one.why()).toBe('not-now');
    hub.readsAs = null;
    await pass(30_100);
    expect(one.why()).toBeNull();
    expect(await askedIn(20_000)).toBe(10);
  });

  it('a fault of the hub: the text stays, and it is tried again in the same way', async () => {
    const one = await open();
    hub.readsAs = 500;
    await pass(2100);
    expect(one.why()).toBe('fault');
    expect(one.entries()).toEqual(log);
    expect(await askedIn(44_100)).toBe(4);
  });

  it.each([
    ['no-conversation', 'no-conversation'],
    [403, 'not-allowed'],
    [404, 'not-allowed'],
  ] as const)('%s: never again, and no text stays', async (readsAs, why) => {
    const one = await open();
    hub.readsAs = readsAs;
    await pass(2100);
    expect(one.why()).toBe(why);
    expect(one.entries()).toEqual([]);
    expect(await askedIn(60_000)).toBe(0);
  });

  it('what is no conversation is a fault', async () => {
    hub.readsAs = 'nonsense' as 'yes';
    expect((await open()).why()).toBe('fault');
  });
});

describe('the text goes', () => {
  it('when the session is taken off the board', async () => {
    const one = await open();
    hub.remove(1);
    await pass(20);
    expect(one.why()).toBe('gone');
    expect(one.entries()).toEqual([]);
    expect(await askedIn(60_000)).toBe(0);
  });

  it('when it went while the hub was away', async () => {
    const one = await open();
    hub.stop();
    hub.sessions = [];
    hub.start();
    await pass(6000);
    expect(one.why()).toBe('gone');
    expect(one.entries()).toEqual([]);
  });

  it.each([4401, 4403])('when the stream ends with %d', async (code) => {
    const one = await open();
    if (code === 4401) hub.known.clear();
    else hub.closesWith = code;
    hub.open[0].hangUp(code);
    await pass(500);
    expect(one.entries()).toEqual([]);
    expect(await askedIn(60_000)).toBe(0);
  });

  it('when the page goes', async () => {
    const one = await open();
    tab.close();
    expect(one.entries()).toEqual([]);
  });

  it('and another one comes, when the log is another one', async () => {
    const one = await open();
    hub.logNumber += 1;
    log.splice(0, 2, make.prompt('Anew.'));
    await pass(2100);
    expect(one.entries()).toEqual(log);
  });
});

describe('a view that is open all day', () => {
  it('begins anew from the end above 2,000 entries, when the reader is there', async () => {
    const one = await open();
    log.push(...many(1990));
    await pass(2500);
    expect(one.entries()).toHaveLength(1992);
    log.push(...many(20));
    await pass(2500);
    // The end, and then what it takes to find the prompt.
    expect(one.entries()).toEqual(log.slice(-800));
    expect(one.hasOlder()).toBe(true);
  });

  it('and not while somebody reads further up', async () => {
    const one = await open();
    one.isAtEnd = false;
    log.push(...many(2100));
    await pass(5000);
    expect(one.entries()).toEqual(log);
    one.isAtEnd = true;
    log.push(make.answer('x'));
    await pass(2500);
    expect(one.entries()).toHaveLength(800);
  });
});

it('sends its credential, and nothing but an id and a place in the address', async () => {
  const addresses: string[] = [];
  const headers: Headers[] = [];
  const { fetch } = hub;
  hub.fetch = ((address: URL, init: RequestInit) => {
    if (address.pathname.includes('conversation')) {
      addresses.push(address.search);
      headers.push(new Headers(init.headers));
    }
    return fetch(address, init);
  }) as typeof fetch;
  tab.load();
  await pass(1000);
  await open();
  await pass(2100);
  expect(addresses).toEqual([
    `?session=${ONE.id}`,
    `?session=${ONE.id}&after=00000001.2`,
  ]);
  for (const one of headers)
    expect(one.get('authorization')).toBe('Bearer mctl_old');
});
