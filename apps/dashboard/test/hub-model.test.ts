import { CONTRACT_VERSION, STREAM } from '@m-control/contracts';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Conversation } from '../src/hub/conversation';
import { entriesFrom } from './entries';
import { FakeBrowser, FakeHub, sessionOf, settingsOf } from './fake-hub';

/**
 * A page and its hub in random order, with everything that can go wrong at once: the hub hangs,
 * ends, comes back, forgets the browser or has another version; streams are lost; the machine
 * sleeps; another tab signs in; a storage refuses. The rules are written down here once more and in
 * another way than in hub.ts, by what the hub really did:
 *
 * - one stream at most;
 * - never `live` when the hub has said nothing for seven seconds. After a sleep the page has a third
 *   of a second to find out;
 * - when all is well again, the page is `live` in time, has what the hub has, and stays so,
 *   whatever happens in the browser;
 * - no conversation is asked for while none is open. An open one has what its log has when all is well, and
 *   nothing when its session is gone;
 * - it does not load itself again more often than there were reasons.
 */

const STEPS = 400;
/** 14 has no full hub in so many steps, and goes on until it had one. */
const SEEDS = [1, 2, 3, 14];
/** A run that was never in one of these shows nothing about it. */
const STATES = ['live', 'silent', 'not-signed-in', 'full', 'unfit'];
/** Each for more than a second. */
const ENOUGH = 20;
const SLICE_MS = 50;

/** mulberry32: the same numbers for the same seed, on every machine. */
function randomFrom(seed: number) {
  let state = seed;
  return (below: number) => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 2 ** 32) * below);
  };
}

beforeEach(() => vi.useFakeTimers({ now: new Date('2026-12-30T08:00:00Z') }));
afterEach(() => vi.useRealTimers());

it.each(SEEDS)(
  'the page is never calm with old data, and never stuck, with the seed %d',
  async (seed) => {
    const below = randomFrom(seed);
    const hub = new FakeHub();
    hub.latency = () => 1 + below(40);
    const browser = new FakeBrowser(hub).signedIn();
    const tab = browser.open();
    /** The last time when something was wrong. Everything after it has to come right by itself. */
    let trouble = Date.now();
    let wokeUp = 0;
    let wasLive = false;
    let reasons = 0;
    let codes = 0;
    const seen = new Map<string, number>();
    const log: string[] = [];

    const make = entriesFrom();
    let open: Conversation | null = null;
    /** What an open conversation can still have to do: a pause after a failure, and one answer after the other. */
    let readAgain = Date.now();
    /** How often an open one was seen with all of its log, and how often with none of it. */
    const read = { whole: 0, gone: 0 };
    let hasFailed = false;
    let grewAt = Date.now();
    /** A page that has loaded itself again has no view. */
    let openOn = 0;

    const isWell = () =>
      hub.mode === 'up' &&
      hub.version === CONTRACT_VERSION &&
      hub.closesWith === null &&
      hub.known.has(browser.credential ?? '');

    const TROUBLE: Record<string, () => void> = {
      freeze: () => hub.freeze(),
      stop: () => hub.stop(),
      kill: () => hub.kill(),
      restart: () => hub.start(),
      'lose the stream': () => hub.open[0]?.hangUp(1006),
      'end the stream': () => hub.open[0]?.hangUp(1011),
      'forget the browser': () => {
        hub.known.clear();
        hub.start();
      },
      'another version': () => {
        hub.version += 1;
        reasons += 1;
        hub.start();
      },
      'say nonsense': () => {
        reasons += 1;
        hub.open[0]?.say('x');
      },
      'too many': () => {
        hub.closesWith = STREAM.closeCodes.TOO_MANY;
        hub.open[0]?.hangUp(1006);
      },
      'a code that is used up': () => tab.page.offerCode('used-up'),
      'a good code': () => {
        const code = `code-${(codes += 1)}`;
        hub.codes.add(code);
        tab.page.offerCode(code);
      },
      'another tab signs in': () => {
        const credential = `mctl_other_${(codes += 1)}`;
        hub.known.add(credential);
        browser.keeps(credential);
        tab.window.dispatchEvent(
          new StorageEvent('storage', { key: 'm-control.credential' })
        );
      },
      'the storage of the tab': () => {
        tab.session.is = (['on', 'off', 'full'] as const)[below(3)];
      },
      load: () => {
        reasons += 1;
        open = null;
        tab.load();
      },
      'a log that cannot be read': () => {
        hub.readsAs = ([500, 'not-now'] as const)[below(2)];
      },
    };
    const wake = (how: () => void) => () => {
      wokeUp = Date.now();
      how();
    };
    /** Nothing of this is a reason to say anything else than before. */
    const NO_TROUBLE: Record<string, () => void> = {
      put: () => hub.put(sessionOf(below(5))),
      remove: () => hub.remove(below(5)),
      'another screen changes a limit': () =>
        hub.change(settingsOf(5 + below(20), 30)),
      'open a session': () => {
        readAgain = Date.now();
        hasFailed = false;
        openOn = tab.loads;
        open = tab.page.openConversation(sessionOf(below(5)).id);
      },
      'close it': () => {
        open?.close();
        expect(open?.entries() ?? []).toEqual([]);
        open = null;
      },
      'a log grows': () => {
        const { id } = sessionOf(below(5));
        const log = hub.logs.get(id) ?? [];
        // So every part that the page gets can be the last one that it asks for.
        if (log.length === 0) hub.logs.set(id, log);
        grewAt = Date.now();
        log.push(make.prompt(), ...make.did('read', 'a'), make.answer('b'));
      },
      'a log is another one': () => {
        hub.logNumber += 1;
      },
      hide: () => tab.hide(),
      show: wake(() => tab.show()),
      resume: wake(() => tab.resume()),
      online: wake(() => tab.window.dispatchEvent(new Event('online'))),
      sleep: () => {
        const ms = 1000 * below(600);
        vi.setSystemTime(Date.now() + ms);
        // Nobody can put anything right while the machine sleeps.
        trouble += ms;
        // As the browser does, in any order with its timers.
        wake(() => (below(2) ? tab.show() : tab.resume()))();
      },
    };
    const heal = () => {
      hub.thaw();
      if (hub.version !== CONTRACT_VERSION || hub.mode === 'down') {
        hub.version = CONTRACT_VERSION;
        hub.start();
      }
      hub.closesWith = null;
      hub.readsAs = null;
      hub.known.add(browser.credential!);
    };

    const check = () => {
      const now = Date.now();
      const { is } = tab;
      const at = `after ${log.slice(-12).join(', ')}: ${is}`;
      seen.set(is, (seen.get(is) ?? 0) + 1);
      expect(hub.open.length, at).toBeLessThanOrEqual(1);
      if (is === 'live' && now - wokeUp > 300 + SLICE_MS)
        expect(now - hub.spokeAt, at).toBeLessThanOrEqual(7000 + SLICE_MS);
      if (!isWell()) trouble = now;
      const calm = now - trouble;
      if (calm === 0) wasLive = false;
      if (is === 'live') wasLive = true;
      else if (calm > 0) {
        // One failure can still be on its way when all is well again.
        if (calm > 3000) expect(wasLive, `${at}, was live`).toBe(false);
        else wasLive = false;
        // An old credential is tried every minute, and a full hub every half.
        expect(calm, at).toBeLessThan(is === 'silent' ? 12_000 : 72_000);
      }
      if (openOn !== tab.loads) open = null;
      if (!open) expect(hub.conversationsAsked.length, at).toBe(asked);
      asked = hub.conversationsAsked.length;
      checkConversation(now, at);
      if (is === 'live' && calm > 1000) {
        const sort = (list: readonly { id: string }[]) =>
          [...list].sort((a, b) => (a.id < b.id ? -1 : 1));
        expect(sort(tab.page.sessions()), at).toEqual(sort(hub.sessions));
        expect(tab.page.settings(), at).toEqual(hub.settings);
      }
      expect(tab.reloads, at).toBeLessThanOrEqual(reasons);
    };

    let asked = 0;
    const checkConversation = (now: number, at: string) => {
      if (!open) return;
      if (open.why() === 'gone') {
        read.gone += 1;
        expect(open.entries(), at).toEqual([]);
      }
      const isReadable =
        tab.is === 'live' &&
        tab.document.visibilityState === 'visible' &&
        hub.readsAs === null &&
        now - wokeUp > 1000;
      if (!isReadable) readAgain = now;
      hasFailed ||= hub.readsAs !== null;
      // A pause after many failures, or the one of a log that is not there.
      const pause = hasFailed ? 32_000 : 11_000;
      if (now - Math.max(readAgain, trouble) < pause) return;
      const log = hub.logs.get(open.session);
      const isThere = hub.sessions.some(({ id }) => id === open!.session);
      if (!isThere) return expect(open.entries(), at).toEqual([]);
      // It was gone once, and a view does not come back by itself.
      if (open.why() === 'gone' || open.why() === 'not-allowed') return;
      if (!log) return expect(open.why(), at).toBe('not-yet');
      const ids = open.entries().map(({ id }) => id);
      const all = log.map(({ id }) => id);
      if (ids.length === 0) return expect(open.why(), at).toBe('not-yet');
      const from = all.indexOf(ids[0]);
      // What came in the last seconds can still be missing at the end.
      const to = now - grewAt > pause ? all.length : from + ids.length;
      expect(all.slice(from, to), at).toEqual(ids);
      read.whole += 1;
    };
    const pick = (from: Record<string, () => void>) => {
      const names = Object.keys(from);
      const name = names[below(names.length)];
      log.push(name);
      if (from === TROUBLE) trouble = Date.now();
      from[name]();
    };
    const missing = () => [
      ...STATES.filter((is) => (seen.get(is) ?? 0) <= ENOUGH),
      ...Object.keys(read).filter((is) => read[is as 'gone'] <= ENOUGH),
    ];
    for (
      let step = 0;
      step < STEPS || (missing().length > 0 && step < 5 * STEPS);
      step += 1
    ) {
      const what = below(10);
      if (what < 3) pick(TROUBLE);
      else if (what < 5) {
        log.push('heal');
        heal();
      } else pick(NO_TROUBLE);
      const ms = below(5) === 0 ? below(80_000) : below(3000);
      log.push(`${ms} ms`);
      for (let i = 0; i < ms / SLICE_MS; i += 1) {
        await vi.advanceTimersByTimeAsync(SLICE_MS);
        check();
      }
    }
    tab.close();
    expect(missing()).toEqual([]);
  },
  60_000
);
