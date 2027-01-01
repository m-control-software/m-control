import { TestBed } from '@angular/core/testing';
import { CONTRACT_VERSION, type Notice, STREAM } from '@m-control/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Now } from '../src/now';
import {
  FakeBrowser,
  FakeHub,
  type Tab,
  deviceOf,
  sessionOf,
  settingsOf,
} from './fake-hub';

/** How the page follows its hub: every row of the tables in the design, by the clock of the test. */

const START = new Date('2026-12-30T14:29:00Z').getTime();
let hub: FakeHub;
let browser: FakeBrowser;

beforeEach(() => {
  vi.useFakeTimers({ now: START });
  hub = new FakeHub();
  browser = new FakeBrowser(hub);
});
afterEach(() => {
  for (const tab of browser.tabs) tab.close();
  vi.useRealTimers();
});

const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);
/** The machine sleeps: the clock goes on, and no timer runs. */
const sleep = (ms: number) => vi.setSystemTime(Date.now() + ms);
async function live(ms = 20_000): Promise<Tab> {
  const tab = browser.signedIn().open();
  await pass(ms);
  expect(tab.is).toBe('live');
  return tab;
}
/** Every state that the page has in this time. */
async function statesFor(tab: Tab, ms: number): Promise<string[]> {
  const states = [tab.is];
  for (let i = 0; i < ms / 10; i += 1) {
    await pass(10);
    if (tab.is !== states.at(-1)) states.push(tab.is);
  }
  return states;
}

describe('a page that is signed in', () => {
  it('sends the credential in the first message, and nowhere else', async () => {
    const tab = await live();
    const [socket] = hub.sockets;
    expect(socket.address).toBe('ws://127.0.0.1:29640/api/stream');
    expect(socket.sent.map((text) => JSON.parse(text))).toEqual([
      { type: 'hello', credential: 'mctl_old', cursor: null },
    ]);
    expect(JSON.stringify(tab.page.state())).not.toContain('mctl_old');
  });

  it('says nothing before it knows, and then since when it is signed in', async () => {
    const tab = browser.signedIn().open();
    expect(tab.is).toBe('starting');
    expect(tab.page.isOld()).toBe(true);
    expect(await statesFor(tab, 1000)).toEqual(['starting', 'live']);
    expect(tab.page.state()).toEqual({
      is: 'live',
      since: '2026-12-01T10:00:00.000Z',
      device: expect.any(String),
    });
  });

  it('is not live with a start alone, when a snapshot has to follow', async () => {
    const tab = browser.signedIn().open();
    await pass(6);
    // As a hub that hangs between the two.
    hub.freeze();
    hub.open[0].say({
      type: 'start',
      contractVersion: CONTRACT_VERSION,
      hubId: sessionOf(1).hubId,
      startedAt: new Date().toISOString(),
      demo: false,
      resumed: false,
      notices: [],
    });
    expect(tab.is).toBe('starting');
    await pass(5000);
    expect(tab.is).toBe('silent');
  });

  it('reads its clock with every message, so no time on it is from before that one', async () => {
    const tab = await live();
    // Between two ticks of the clock, wherever they are.
    for (const ms of [1300, 1450, 1700]) {
      await pass(ms);
      hub.put(sessionOf(1, { readAt: new Date().toISOString() }));
      const sent = Date.now();
      await pass(50);
      expect(tab.page.sessions()).toHaveLength(1);
      expect(TestBed.inject(Now).now()).toBeGreaterThanOrEqual(sent);
    }
  });

  it('has what the hub has, as it changes', async () => {
    hub.put(sessionOf(1));
    const tab = await live();
    hub.put(sessionOf(2));
    hub.put(deviceOf(7));
    hub.remove(1);
    await pass(100);
    expect(tab.page.sessions()).toEqual([sessionOf(2)]);
    expect(tab.page.devices()).toEqual([deviceOf(7)]);
    expect(tab.page.isOld()).toBe(false);
  });

  it('has one device less when another browser is removed, without a reload', async () => {
    hub.put(deviceOf(7));
    hub.put(deviceOf(8));
    const tab = await live();
    hub.removeDevice(7);
    expect(await statesFor(tab, 100)).toEqual(['live']);
    expect(tab.page.devices()).toEqual([deviceOf(8)]);
    expect(tab.reloads).toBe(0);
  });

  it('says within a second that it was removed, and is in again with a new code', async () => {
    hub.put(deviceOf(7));
    const tab = await live();
    hub.removeDevice(7, 'mctl_old');
    expect(await statesFor(tab, 1000)).toEqual(['live', 'not-signed-in']);
    expect(tab.page.state()).toEqual({ is: 'not-signed-in', wasBefore: true });
    expect(tab.page.devices()).toEqual([]);
    const { length } = hub.sockets;
    await pass(10 * 60_000);
    // Once a minute, in case that it was the list and not the user.
    expect(hub.sockets.length - length).toBeLessThanOrEqual(20);
    hub.codes.add('new');
    tab.page.offerCode('new');
    await pass(1000);
    expect(tab.is).toBe('live');
  });

  it('goes on from its cursor after a lost connection, and flickers not', async () => {
    const tab = await live();
    hub.put(sessionOf(1));
    await pass(100);
    hub.open[0].hangUp(1006);
    hub.put(sessionOf(2));
    expect(await statesFor(tab, 3000)).toEqual(['live']);
    expect(JSON.parse(hub.open[0].sent[0]).cursor).toBe('1.1');
    expect(tab.page.sessions()).toHaveLength(2);
    expect(hub.open).toHaveLength(1);
  });

  it('asks the health every five seconds', async () => {
    await live(20_100);
    expect(hub.asked).toBe(5);
  });
});

describe('a demo', () => {
  it('is known from the first message of the stream, and stays while the hub is gone', async () => {
    hub.isDemo = true;
    hub.put(sessionOf(1));
    const tab = browser.signedIn().open();
    // As behind a dev server, where nobody has written it into the page.
    expect(tab.page.isDemo()).toBe(false);
    await pass(1000);
    expect(tab.page.isDemo()).toBe(true);
    expect(tab.page.sessions()).toHaveLength(1);
    hub.stop();
    await pass(60_000);
    expect(tab.is).toBe('silent');
    expect(tab.page.isDemo()).toBe(true);
  });

  it('is known before that from the page', async () => {
    document.head.innerHTML = '<meta name="m-control-demo" content="yes">';
    TestBed.resetTestingModule();
    try {
      hub.isDemo = true;
      const tab = browser.open();
      expect(tab.page.isDemo()).toBe(true);
      await pass(1000);
      expect(tab.is).toBe('not-signed-in');
      expect(tab.page.isDemo()).toBe(true);
    } finally {
      document.head.innerHTML = '';
    }
  });

  it('is over with the first message of a real hub, and so are its sessions', async () => {
    hub.isDemo = true;
    hub.put(sessionOf(1));
    const tab = await live();
    expect(tab.page.sessions()).toHaveLength(1);
    hub.stop();
    hub.isDemo = false;
    hub.sessions = [];
    // It says only the first of its two messages, as one that hangs in between.
    hub.isMute = true;
    hub.start();
    await pass(1000);
    expect(tab.page.isDemo()).toBe(true);
    hub.open[0].say({
      type: 'start',
      contractVersion: CONTRACT_VERSION,
      hubId: sessionOf(1).hubId,
      startedAt: new Date().toISOString(),
      demo: false,
      resumed: false,
      notices: [],
    });
    expect(tab.page.isDemo()).toBe(false);
    expect(tab.page.sessions()).toEqual([]);
    hub.isMute = false;
    await pass(20_000);
    expect(tab.is).toBe('live');
    expect(tab.page.isDemo()).toBe(false);
  });
});

describe('a hub that is gone', () => {
  it.each(['stop', 'kill'] as const)(
    'is said at once after a %s, with the time when it was heard',
    async (how) => {
      const tab = await live();
      hub.put(sessionOf(1));
      await pass(1000);
      const heard = START + 20_005;
      hub[how]();
      await pass(400);
      expect(tab.is).toBe('silent');
      expect(tab.page.isOld()).toBe(true);
      expect(tab.page.heard()).toBe(heard);
      // What it had is still there.
      expect(tab.page.sessions()).toHaveLength(1);
      await pass(180_000);
      expect(tab.is).toBe('silent');
      expect(tab.page.heard()).toBe(heard);
      expect(TestBed.inject(Now).now() - heard).toBeGreaterThan(175_000);
    }
  );

  it.each([400, 3000, 60_000])(
    'is found again after %d ms, by itself',
    async (ms) => {
      const tab = await live();
      hub.stop();
      await pass(ms);
      hub.start();
      hub.put(sessionOf(3));
      await pass(5100);
      expect(tab.is).toBe('live');
      expect(tab.page.sessions()).toEqual([sessionOf(3)]);
      expect(hub.open).toHaveLength(1);
      expect(tab.reloads).toBe(0);
    }
  );

  it('is tried after a growing pause', async () => {
    await live();
    hub.stop();
    const before = hub.sockets.length;
    const at: number[] = [];
    for (let ms = 0; ms < 25_000; ms += 10) {
      await pass(10);
      if (hub.sockets.length > before + at.length) at.push(ms);
    }
    const pauses = at.map((ms, i) => ms - (at[i - 1] ?? 0));
    expect(pauses.map((ms) => Math.round(ms / 100) / 10)).toEqual([
      0.5, 1, 2, 4, 5, 5, 5,
    ]);
  });

  it('that ends every stream after its start is not asked in a loop', async () => {
    const tab = browser.signedIn().open();
    for (let i = 0; i < 6000; i += 1) {
      await pass(10);
      if (tab.is === 'live') hub.open[0].hangUp(1011);
    }
    // A minute.
    expect(hub.sockets.length).toBeLessThan(18);
  });

  it('that says nothing on a new stream is given another one', async () => {
    hub.isMute = true;
    const tab = browser.signedIn().open();
    await pass(4600);
    expect(tab.is).toBe('silent');
    hub.isMute = false;
    await pass(1000);
    expect(tab.is).toBe('live');
    expect(hub.open).toHaveLength(1);
  });

  it('is said within five seconds when the page is loaded', async () => {
    hub.freeze();
    const tab = browser.signedIn().open();
    expect(await statesFor(tab, 5000)).toEqual(['starting', 'silent']);
    expect(tab.page.heard()).toBeNull();
    hub.thaw();
    await pass(5500);
    expect(tab.is).toBe('live');
  });
});

describe('a hub that hangs', () => {
  it('is said within seven seconds, and the stream stays open', async () => {
    const tab = await live(22_000);
    hub.freeze();
    await pass(7100);
    expect(tab.is).toBe('silent');
    expect(tab.page.heard()).toBe(START + 20_005);
    await pass(60_000);
    expect(tab.is).toBe('silent');
    hub.thaw();
    await pass(5100);
    expect(tab.is).toBe('live');
    // It goes on with the one that it had.
    expect(hub.sockets).toHaveLength(1);
  });

  it('is there again with the first message', async () => {
    const tab = await live();
    hub.freeze();
    await pass(8000);
    hub.put(sessionOf(1));
    hub.thaw();
    await pass(10);
    expect(tab.is).toBe('live');
    expect(tab.page.sessions()).toHaveLength(1);
  });

  it('and is killed, is found again', async () => {
    const tab = await live();
    hub.freeze();
    await pass(8000);
    hub.kill();
    await pass(8000);
    hub.start();
    await pass(5100);
    expect(tab.is).toBe('live');
  });

  it('does not count when it was heard since it was asked', async () => {
    const tab = await live(20_000);
    // This question gets no answer, and one that comes later does.
    const { fetch } = hub;
    hub.latency = () => 3000;
    await pass(100);
    hub.latency = () => 5;
    tab.resume();
    expect(await statesFor(tab, 4000)).toEqual(['live']);
    expect(hub.fetch).toBe(fetch);
  });
});

describe('a page that is shown again', () => {
  it('stays as it is with a healthy hub, also after an hour', async () => {
    const tab = await live();
    for (const wake of ['show', 'resume'] as const) {
      sleep(3_600_000);
      tab[wake]();
      expect(await statesFor(tab, 6000)).toEqual(['live']);
      expect(tab.page.heard()).toBeGreaterThan(Date.now() - 6000);
    }
    expect(hub.sockets).toHaveLength(1);
  });

  it('says after a third of a second that the hub does not answer', async () => {
    const tab = await live();
    const heard = tab.page.heard();
    hub.freeze();
    sleep(600_000);
    tab.show();
    await pass(290);
    expect(tab.is).toBe('live');
    await pass(20);
    expect(tab.is).toBe('silent');
    expect(tab.page.heard()).toBe(heard);
    expect(TestBed.inject(Now).now()).toBeGreaterThan(heard! + 600_000);
  });

  it('says it after two seconds when the hub was heard just before', async () => {
    const tab = await live(21_000);
    hub.freeze();
    tab.hide();
    sleep(3000);
    tab.show();
    await pass(1900);
    expect(tab.is).toBe('live');
    await pass(200);
    expect(tab.is).toBe('silent');
  });

  it('connects at once, whatever the pause', async () => {
    const tab = await live();
    hub.stop();
    await pass(17_000);
    hub.start();
    tab.show();
    await pass(50);
    expect(tab.is).toBe('live');
  });

  it('gets what it missed when its stream was lost while it was frozen', async () => {
    const tab = await live();
    sleep(15_000);
    hub.put(deviceOf(5));
    tab.resume();
    hub.open[0].hangUp(1006);
    expect(await statesFor(tab, 5000)).toEqual(['live']);
    expect(tab.page.devices()).toEqual([deviceOf(5)]);
  });

  it.each([
    ['online', (tab: Tab) => tab.window.dispatchEvent(new Event('online'))],
    [
      'pageshow',
      (tab: Tab) =>
        tab.window.dispatchEvent(
          new PageTransitionEvent('pageshow', { persisted: true })
        ),
    ],
    ['resume', (tab: Tab) => tab.resume()],
    ['show', (tab: Tab) => tab.show()],
  ])('asks at that moment: %s', async (_what, wake) => {
    const tab = await live(21_000);
    const { asked } = hub;
    tab.hide();
    await pass(100);
    expect(hub.asked).toBe(asked);
    wake(tab);
    await pass(10);
    expect(hub.asked).toBe(asked + 1);
  });

  it('notices by a timer that came late that the machine has slept', async () => {
    const tab = await live(21_000);
    hub.freeze();
    sleep(60_000);
    await pass(4000);
    // The timer is due after four seconds, and the page needs no other 2 seconds.
    await pass(350);
    expect(tab.is).toBe('silent');
  });

  it('takes a question that slept with the machine for nothing', async () => {
    const tab = await live(19_990);
    // The machine sleeps before the answer is there, and its timers are due first afterwards.
    hub.latency = () => 3000;
    await pass(20);
    hub.latency = () => 5;
    sleep(60_000);
    expect(await statesFor(tab, 4000)).toEqual(['live']);
  });
});

describe('what the end of a stream means', () => {
  const { closeCodes } = STREAM;

  it('nobody that the hub knows, only when it says so twice', async () => {
    const tab = browser.signedIn().open();
    await pass(6);
    hub.open[0].hangUp(closeCodes.NOT_SIGNED_IN);
    // The hub also says that for a hello that came too late.
    expect(await statesFor(tab, 1000)).toEqual(['starting', 'live']);
    browser.storage.clear();
    browser.keeps('mctl_nobody');
    const other = browser.open();
    expect(await statesFor(other, 1000)).toEqual(['starting', 'not-signed-in']);
    expect(other.page.state()).toEqual({
      is: 'not-signed-in',
      wasBefore: true,
    });
    expect(browser.credential).toBe('mctl_nobody');
  });

  it.each([closeCodes.INVALID_REQUEST, closeCodes.TOO_LARGE])(
    'the hub cannot read the page: %d',
    async (code) => {
      hub.closesWith = code;
      const tab = browser.signedIn().open();
      await pass(1000);
      expect(tab.is).toBe('unfit');
      expect(tab.reloads).toBe(1);
    }
  );

  it('this device may see nothing, and is not tried again', async () => {
    hub.closesWith = closeCodes.NOT_ALLOWED;
    const tab = browser.signedIn().open();
    await pass(1000);
    expect(tab.is).toBe('not-allowed');
    tab.show();
    await pass(200_000);
    expect(tab.is).toBe('not-allowed');
    expect(hub.sockets).toHaveLength(1);
  });

  it('this device may see nothing, and a new code makes another one', async () => {
    hub.closesWith = closeCodes.NOT_ALLOWED;
    const tab = browser.signedIn().open();
    await pass(1000);
    hub.closesWith = null;
    hub.codes.add('a-code');
    tab.page.offerCode('a-code');
    await pass(100);
    expect(tab.is).toBe('live');
    expect(browser.credential).toBe('mctl_1');
  });

  it('too many are open: after 5 s, 10 s, and then every 30', async () => {
    hub.closesWith = closeCodes.TOO_MANY;
    const tab = browser.signedIn().open();
    await pass(1000);
    expect(tab.is).toBe('full');
    const counts: number[] = [];
    for (const ms of [5000, 10_000, 30_000, 30_000]) {
      await pass(ms);
      expect(tab.is).toBe('full');
      counts.push(hub.sockets.length);
    }
    expect(counts).toEqual([2, 3, 4, 5]);
    hub.closesWith = null;
    await pass(30_000);
    expect(tab.is).toBe('live');
  });

  it('too many are open, also after it was live: a code that comes meanwhile is kept', async () => {
    const tab = await live();
    // The hub goes on without this browser, and is full. No hub of today ends a stream like this.
    hub.known.clear();
    hub.closesWith = closeCodes.TOO_MANY;
    hub.open[0].hangUp(closeCodes.TOO_MANY);
    await pass(100);
    expect(tab.is).toBe('full');
    hub.codes.add('a-code');
    tab.page.offerCode('a-code');
    hub.closesWith = null;
    await pass(1000);
    expect(tab.is).toBe('live');
    expect(hub.traded).toEqual(['a-code']);
  });

  it('is nothing when the page has closed it', async () => {
    const tab = await live();
    const [socket] = hub.sockets;
    tab.load();
    await pass(100);
    socket.dispatchEvent(new CloseEvent('close', { code: 4401 }));
    await pass(100);
    expect(tab.is).toBe('live');
  });
});

describe('a page that does not fit', () => {
  const NEXT = CONTRACT_VERSION + 1;

  it('loads itself again once, says so, and stays', async () => {
    const tab = await live();
    const other = browser.open();
    await pass(1000);
    hub.stop();
    hub.version = NEXT;
    hub.start();
    await pass(6000);
    for (const one of [tab, other]) {
      expect(one.is).toBe('unfit');
      expect(one.reloads).toBe(1);
      expect(one.page.sessions()).toEqual([]);
    }
    await pass(600_000);
    tab.show();
    await pass(1000);
    expect([tab.is, tab.reloads]).toEqual(['unfit', 1]);
    expect(hub.open).toHaveLength(0);
  });

  it('is signed in when the page of the new hub fits, and may load again later', async () => {
    const tab = await live();
    hub.version = NEXT;
    hub.start();
    await pass(400);
    // What a reload brings: here the hub that the page was made for.
    hub.version = CONTRACT_VERSION;
    await pass(12_000);
    expect([tab.is, tab.reloads]).toEqual(['live', 1]);
    expect(tab.session.length).toBe(0);
  });

  it('goes on by itself when a hub comes that fits', async () => {
    const tab = await live();
    hub.version = NEXT;
    hub.start();
    await pass(6000);
    expect(tab.is).toBe('unfit');
    hub.version = CONTRACT_VERSION;
    hub.start();
    await pass(6000);
    expect([tab.is, tab.reloads]).toEqual(['live', 1]);
  });

  it.each([1, 100])(
    'does not load itself in a loop when the stream says another version than the health, after %d ms',
    async (ms) => {
      hub.healthVersion = NEXT;
      hub.answersIn = ms;
      const tab = browser.signedIn().open();
      await pass(60_000);
      expect([tab.is, tab.reloads]).toEqual(['unfit', 1]);
    }
  );

  it('does not load itself in a loop when only the health fits', async () => {
    hub.version = NEXT;
    hub.healthVersion = CONTRACT_VERSION;
    const tab = browser.signedIn().open();
    await pass(60_000);
    expect([tab.is, tab.reloads]).toEqual(['unfit', 1]);
  });

  it('is told by the health too, before anybody is signed in', async () => {
    const tab = browser.open();
    await pass(1000);
    expect(tab.is).toBe('not-signed-in');
    hub.version = NEXT;
    await pass(6000);
    expect([tab.is, tab.reloads]).toEqual(['unfit', 1]);
  });

  it('reads the version before the rest, which it may not know', async () => {
    const tab = browser.signedIn().open();
    hub.latency = () => 0;
    await pass(0);
    hub.version = NEXT;
    hub.sockets[0].say({ type: 'start', contractVersion: NEXT, x: 1 });
    await pass(2000);
    expect([tab.is, tab.reloads]).toEqual(['unfit', 1]);
    expect(tab.session.getItem('m-control.loaded-again-for')).toBe(
      String(NEXT)
    );
  });

  it.each(['x', '{}', '{"type":"changed","topic":"sessions","cursor":"1.9"}'])(
    'loads itself again once for the message %s',
    async (text) => {
      const tab = await live();
      hub.open[0].say(text);
      expect(tab.page.isOld()).toBe(true);
      await pass(6000);
      expect([tab.is, tab.reloads]).toEqual(['live', 1]);
      // The hub does it again and again, each time after a good start.
      for (let i = 0; i < 20; i += 1) {
        hub.open[0]?.say(text);
        await pass(30_000);
      }
      expect(tab.reloads).toBe(1);
      hub.open[0]?.say(text);
      await pass(100);
      expect(tab.is).toBe('unfit');
      // It asks for everything again, or it would get the same message from its cursor.
      await pass(61_000);
      expect(tab.is).toBe('live');
      expect(JSON.parse(hub.open[0].sent[0]).cursor).toBeNull();
    }
  );

  it.each(['off', 'full'] as const)(
    'does not load itself again when its storage is %s: it could not know',
    async (is) => {
      const tab = await live();
      tab.session.is = is;
      hub.version = NEXT;
      hub.start();
      await pass(20_000);
      expect([tab.is, tab.reloads]).toEqual(['unfit', 0]);
    }
  );

  it('takes a second start for a message that is not valid', async () => {
    const tab = await live();
    hub.open[0].say({
      type: 'start',
      contractVersion: CONTRACT_VERSION,
      hubId: sessionOf(1).hubId,
      startedAt: new Date().toISOString(),
      demo: false,
      resumed: true,
      notices: [],
    });
    await pass(1000);
    expect(tab.reloads).toBe(1);
  });
});

describe('the sign-in', () => {
  it('trades the code of the address, and keeps what it gets', async () => {
    hub.codes.add('a-code');
    const tab = browser.open('a-code');
    expect(await statesFor(tab, 1000)).toEqual(['starting', 'live']);
    expect(hub.traded).toEqual(['a-code']);
    expect(browser.credential).toBe('mctl_1');
    expect(tab.page.state()).toMatchObject({ since: expect.any(String) });
  });

  it('spends no code of a browser that is signed in', async () => {
    hub.codes.add('a-code');
    const tab = browser.signedIn().open('a-code');
    await pass(1000);
    tab.page.offerCode('another');
    // Nor later, when the hub does not know the browser any more.
    hub.known.clear();
    hub.start();
    await pass(10_000);
    expect(tab.is).toBe('not-signed-in');
    expect(hub.traded).toEqual([]);
  });

  it('trades the code when the hub does not know the credential', async () => {
    browser.keeps('mctl_gone');
    hub.codes.add('a-code');
    const tab = browser.open('a-code');
    await pass(1000);
    expect(tab.is).toBe('live');
    expect(browser.credential).toBe('mctl_1');
  });

  it('says that there is neither', async () => {
    const tab = browser.open();
    await pass(1000);
    expect(tab.page.state()).toEqual({ is: 'not-signed-in', wasBefore: false });
    expect(hub.sockets).toHaveLength(0);
  });

  it.each([false, true])(
    'says that a code is used up, and keeps the old credential: %s',
    async (isOld) => {
      if (isOld) browser.keeps('mctl_gone');
      const tab = browser.open('used-up');
      await pass(1000);
      expect(tab.is).toBe('code-refused');
      expect(browser.credential).toBe(isOld ? 'mctl_gone' : null);
      // Also after it has tried the old one again.
      await pass(130_000);
      expect(tab.is).toBe('code-refused');
      expect(hub.traded).toEqual(['used-up']);
    }
  );

  it('says that the hub signs nobody in, and goes on when one does that knows it', async () => {
    browser.keeps('mctl_old');
    hub.signsIn = false;
    const tab = browser.open('a-code');
    await pass(1000);
    expect(tab.is).toBe('sign-in-failed');
    hub.known.add('mctl_old');
    await pass(61_000);
    expect(tab.is).toBe('live');
  });

  it('makes no device for a browser that keeps nothing', async () => {
    hub.codes.add('a-code');
    browser.storage.is = 'off';
    const tab = browser.open('a-code');
    await pass(1000);
    expect(tab.page.state()).toEqual({ is: 'not-signed-in', wasBefore: false });
    expect(hub.made).toBe(0);
  });

  it('is signed in with an answer that comes late', async () => {
    hub.codes.add('a-code');
    const tab = browser.open('a-code');
    hub.freeze();
    await pass(4600);
    expect(tab.is).toBe('silent');
    await pass(15_000);
    tab.show();
    await pass(400);
    expect(tab.is).toBe('silent');
    hub.thaw();
    await pass(200);
    expect(tab.is).toBe('live');
    expect(hub.made).toBe(1);
    expect(browser.credential).toBe('mctl_1');
  });

  it('says so when only the sign-in takes long, and goes on with it', async () => {
    hub.codes.add('a-code');
    hub.tradesIn = 9000;
    const tab = browser.open('a-code');
    expect(await statesFor(tab, 5000)).toEqual(['starting', 'silent']);
    await pass(5000);
    expect(tab.is).toBe('live');
    expect(hub.made).toBe(1);
  });

  it('says "code refused" when the answer is late and a no', async () => {
    const tab = browser.open('a-code');
    hub.freeze();
    await pass(70_000);
    hub.thaw();
    await pass(200);
    expect(tab.is).toBe('code-refused');
  });

  it('goes on when the hub ends while the code is traded', async () => {
    const tab = browser.open('a-code');
    hub.freeze();
    await pass(1000);
    hub.kill();
    await pass(1000);
    expect(tab.is).toBe('silent');
    hub.start();
    await pass(6000);
    // Its codes went with the hub that is gone.
    expect(tab.is).toBe('code-refused');
  });

  it('takes a code that reaches an open page', async () => {
    const tab = browser.open();
    await pass(1000);
    hub.codes.add('a-code');
    tab.page.offerCode('a-code');
    await pass(100);
    expect(tab.is).toBe('live');
    expect(hub.made).toBe(1);
  });

  it('takes a new code after one that was refused', async () => {
    const tab = browser.open('used-up');
    hub.codes.add('a-code');
    // One comes while the other is on its way.
    tab.page.offerCode('a-code');
    await pass(1000);
    expect(tab.is).toBe('live');
    expect(hub.made).toBe(1);
  });

  it.each([
    ['two codes', ['one', 'two']],
    ['one code', ['one', 'one']],
  ])('makes one device of two tabs with %s', async (_what, codes) => {
    for (const code of codes) hub.codes.add(code);
    const tabs = codes.map((code) => browser.open(code));
    const idle = browser.open();
    await pass(1000);
    expect([...tabs, idle].map((tab) => tab.is)).toEqual([
      'live',
      'live',
      'live',
    ]);
    expect(hub.made).toBe(1);
    expect(hub.open).toHaveLength(3);
  });

  it('leaves one stream when another tab signs in while one is opened', async () => {
    const tab = browser.signedIn().open();
    hub.freeze();
    await pass(10);
    expect(hub.open).toHaveLength(1);
    hub.known.add('mctl_new');
    browser.keeps('mctl_new');
    tab.window.dispatchEvent(
      new StorageEvent('storage', { key: 'm-control.credential' })
    );
    expect(hub.open).toHaveLength(1);
    hub.thaw();
    await pass(100);
    expect(tab.is).toBe('live');
    expect(hub.open.map(({ sent }) => JSON.parse(sent[0]).credential)).toEqual([
      'mctl_new',
    ]);
  });

  it('works without locks, and both tabs end signed in', async () => {
    browser.hasLocks = false;
    hub.codes.add('one');
    const tabs = [browser.open('one'), browser.open('one')];
    await pass(1000);
    expect(tabs.map((tab) => tab.is)).toEqual(['live', 'live']);
    expect(hub.made).toBe(1);
  });

  it('is there again in every tab after the list of devices was lost', async () => {
    const tab = await live();
    const other = browser.open();
    await pass(1000);
    hub.known.clear();
    hub.start();
    await pass(10_000);
    expect([tab.is, other.is]).toEqual(['not-signed-in', 'not-signed-in']);
    expect(tab.page.devices()).toEqual([]);
    hub.codes.add('a-code');
    browser.open('a-code');
    await pass(100);
    expect([tab.is, other.is]).toEqual(['live', 'live']);
  });

  it.each([
    ['at the next start of the hub', 5100, false],
    ['when the page is shown', 50, true],
  ])('knows an old credential again %s', async (_what, ms, isShown) => {
    const tab = await live();
    hub.known.clear();
    hub.start();
    await pass(10_000);
    expect(tab.is).toBe('not-signed-in');
    hub.stop();
    await pass(6000);
    expect(tab.is).toBe('silent');
    hub.known.add('mctl_old');
    hub.start();
    if (isShown) tab.show();
    await pass(ms);
    expect(tab.is).toBe('live');
  });

  it('knows an old credential again within a minute, also when the hub was gone for a moment only', async () => {
    const tab = browser.signedIn().open();
    hub.known.clear();
    await pass(1000);
    expect(tab.is).toBe('not-signed-in');
    hub.known.add('mctl_old');
    await pass(60_000);
    expect(tab.is).toBe('live');
  });
});

describe('the notices of the hub', () => {
  const KINDS: Notice['kind'][] = ['store-replaced', 'devices-lost'];
  beforeEach(() => (hub.notices = [...KINDS]));

  it('are there until they are closed, in every tab and after a reload', async () => {
    const tab = await live();
    const other = browser.open();
    await pass(1000);
    expect(tab.page.notices()).toEqual(KINDS);
    tab.page.close('store-replaced');
    expect(tab.page.notices()).toEqual(['devices-lost']);
    await pass(50);
    expect(other.page.notices()).toEqual(['devices-lost']);
    other.page.close('devices-lost');
    await pass(50);
    expect(tab.page.notices()).toEqual([]);
    tab.load();
    await pass(1000);
    expect(tab.page.notices()).toEqual([]);
    expect(browser.open().page.notices()).toEqual([]);
  });

  it('stay closed after a lost connection, and are news from a later start', async () => {
    const tab = await live();
    tab.page.close('store-replaced');
    hub.open[0].hangUp(1006);
    await pass(1000);
    expect(tab.page.notices()).toEqual(['devices-lost']);
    hub.start();
    await pass(6000);
    expect(tab.page.notices()).toEqual(KINDS);
  });

  it('stay closed in this tab when the browser keeps nothing', async () => {
    const tab = await live();
    browser.storage.is = 'full';
    tab.page.close('store-replaced');
    hub.open[0].hangUp(1006);
    await pass(1000);
    expect(tab.page.notices()).toEqual(['devices-lost']);
  });

  it('are back when another tab has emptied the storage, as after a reload', async () => {
    const tab = await live();
    const other = browser.open();
    await pass(1000);
    other.page.close('store-replaced');
    await pass(50);
    expect(tab.page.notices()).toEqual(['devices-lost']);
    browser.storage.clear();
    // The browser names no key then.
    tab.window.dispatchEvent(new StorageEvent('storage', { key: null }));
    expect(tab.page.notices()).toEqual(KINDS);
    expect(tab.is).toBe('live');
  });

  it('stay while the hub does not answer, and go when nobody is signed in', async () => {
    const tab = await live();
    hub.stop();
    await pass(1000);
    expect(tab.page.notices()).toEqual(KINDS);
    hub.known.clear();
    hub.start();
    await pass(6000);
    expect(tab.is).toBe('not-signed-in');
    expect(tab.page.notices()).toEqual([]);
  });
});

it('leaves nothing behind when it ends', async () => {
  const tab = await live(21_000);
  tab.close();
  expect(hub.open).toHaveLength(0);
  const { asked } = hub;
  await pass(60_000);
  expect(hub.asked).toBe(asked);
  expect(hub.sockets).toHaveLength(1);
});

describe('a change of the settings', () => {
  it('goes to the hub with the credential in a header and a key of its own, and comes back on the stream', async () => {
    const tab = await live();
    expect(tab.page.settings()).toEqual(settingsOf(10, 30));
    const [one, two] = [
      tab.page.changeSettings({ alertMin: 15 }),
      tab.page.changeSettings({ alertMin: 15 }),
    ];
    await pass(50);
    expect([await one, await two]).toEqual(['ok', 'ok']);
    expect(hub.changesAsked).toEqual([{ alertMin: 15 }, { alertMin: 15 }]);
    expect(hub.keys.size).toBe(2);
    expect(tab.page.settings()).toEqual(settingsOf(15, 30));
  });

  it.each<[string, string, () => void, object]>([
    [
      'crossed',
      'would let the limits cross',
      () => undefined,
      { alertMin: 30 },
    ],
    ['failed', 'cannot be saved', () => (hub.savesNothing = true), {}],
    [
      'not-signed-in',
      'comes from a browser that was removed',
      () => hub.known.clear(),
      {},
    ],
    ['no-answer', 'finds no hub', () => hub.stop(), {}],
    ['no-answer', 'finds a hub that hangs', () => hub.freeze(), {}],
  ])('is %s when it %s', async (result, _what, happens, more) => {
    const tab = await live();
    happens();
    const asked = tab.page.changeSettings({ alertMin: 15, ...more });
    await pass(2100);
    expect(await asked).toBe(result);
    expect(tab.page.settings()).toEqual(settingsOf(10, 30));
  });

  it('is asked for by nobody who is not signed in', async () => {
    const tab = browser.open();
    await pass(100);
    expect(await tab.page.changeSettings({ alertMin: 15 })).toBe(
      'not-signed-in'
    );
    expect(hub.changesAsked).toEqual([]);
    expect(tab.page.settings()).toBeNull();
  });

  it('is on every other screen without a question', async () => {
    const tab = await live();
    hub.change({ takeoverMin: 45 });
    await pass(50);
    expect(tab.page.settings()).toEqual(settingsOf(10, 45));
  });
});
