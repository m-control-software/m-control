import type { HookSays, Moment } from '@m-control/agents';
import type { HookEvent } from '@m-control/contracts';
import { describe, expect, it } from 'vitest';
import { HookEvents, MOST_WAITING, type NotUsed } from '../src/app/hook-events';

/** The way of an event to its session, with sources and a clock of the test. */

const NOON = Date.parse('2026-12-31T12:00:00Z');

class Clock {
  now = 0;
  timers = new Map<object, { at: number; act: () => void }>();
  wall = () => NOON + this.now;
  elapsed = () => this.now;
  after = (ms: number, act: () => void) => {
    const timer = {};
    this.timers.set(timer, { at: this.now + ms, act });
    return () => void this.timers.delete(timer);
  };
  pass(ms: number): void {
    const end = this.now + ms;
    for (;;) {
      const [due] = [...this.timers]
        .filter(([, { at }]) => at <= end)
        .sort(([, a], [, b]) => a.at - b.at);
      if (!due) break;
      this.timers.delete(due[0]);
      this.now = due[1].at;
      due[1].act();
    }
    this.now = end;
  }
}

function hub() {
  const clock = new Clock();
  /** The ids that somebody has now. */
  const there = new Set<string>();
  const heard: [string, HookSays, Moment][] = [];
  const logged: NotUsed[] = [];
  let asked = 0;
  let changes = 0;
  const events = new HookEvents({
    clock,
    sources: {
      hear: (agent, agentId, says, at) => {
        asked += 1;
        expect(agent).toBe('claude');
        if (there.has(agentId)) heard.push([agentId, says, at]);
        return there.has(agentId);
      },
    },
    onChanged: () => (changes += 1),
    onNotUsed: (counts) => logged.push(counts),
  });
  return {
    clock,
    there,
    heard,
    logged,
    events,
    get asked() {
      return asked;
    },
    get changes() {
      return changes;
    },
    say: (change: Partial<HookEvent> = {}) =>
      events.take({
        harness: 'claude',
        event: 'Notification',
        sessionId: 'a',
        kind: 'permission_prompt',
        ...change,
      }),
  };
}
const asks = { is: 'asks', for: 'permission', adds: true };
const taken = { taken: true };

describe('an event for a session that is there', () => {
  it('gets to it at once, with the time of its arrival', () => {
    const h = hub();
    h.there.add('a');
    h.clock.pass(7);
    expect(h.say()).toEqual(taken);
    expect(h.heard).toEqual([['a', asks, { wall: NOON + 7, elapsed: 7 }]]);
    h.clock.pass(20);
    expect(h.changes).toBe(1);
  });

  it('is one change of the board together with those that come right after it', () => {
    const h = hub();
    h.there.add('a');
    for (let n = 0; n < 1000; n++) h.say();
    expect(h.changes).toBe(0);
    h.clock.pass(20);
    expect(h.changes).toBe(1);
    h.clock.pass(1000);
    expect(h.changes).toBe(1);
    h.say();
    h.clock.pass(20);
    expect(h.changes).toBe(2);
  });
});

describe('an event for a session that nobody has', () => {
  it('waits for it, and counts from when it arrived', () => {
    const h = hub();
    expect(h.say()).toEqual(taken);
    h.clock.pass(1000);
    h.events.lookAgain();
    expect(h.heard).toEqual([]);
    h.there.add('a');
    h.events.lookAgain();
    h.events.lookAgain();
    expect(h.heard).toEqual([['a', asks, { wall: NOON, elapsed: 0 }]]);
    h.clock.pass(20);
    expect(h.changes).toBe(1);
  });

  it('keeps its place behind those that came before it', () => {
    const h = hub();
    h.say();
    h.say({ kind: 'agent_needs_input' });
    h.there.add('a');
    h.events.lookAgain();
    expect(h.heard.map(([, says]) => says.for)).toEqual([
      'permission',
      'input',
    ]);
  });

  it.each([
    ['when a read ends', true],
    ['when none ends', false],
  ])('is gone after five seconds, %s', (_when, isRead) => {
    const h = hub();
    h.say();
    h.clock.pass(4999);
    h.say({ sessionId: 'b' });
    h.clock.pass(1);
    if (isRead) h.events.lookAgain();
    h.there.add('a').add('b');
    h.events.lookAgain();
    expect(h.heard.map(([id]) => id)).toEqual(['b']);
    expect(h.changes).toBe(0);
  });

  it('is one of a hundred at most, and no timer is left of ten thousand', () => {
    const h = hub();
    for (let n = 0; n < 10_000; n++)
      expect(h.say({ sessionId: `id-${n}` })).toEqual(taken);
    const asked = h.asked;
    h.events.lookAgain();
    expect(h.asked - asked).toBe(MOST_WAITING);
    h.clock.pass(60_000);
    expect(h.clock.timers.size).toBe(0);
    expect(h.logged).toEqual([{ unknown: 0, noSession: 100, tooMany: 9900 }]);
    const later = h.asked;
    h.events.lookAgain();
    expect(h.asked).toBe(later);
  });
});

describe('what was not used', () => {
  it('is one line a minute, with numbers and no word of an event', () => {
    const h = hub();
    for (let n = 0; n < 1000; n++) h.say({ event: 'Zebra', kind: null });
    h.say({ sessionId: null });
    h.clock.pass(59_999);
    expect(h.logged).toEqual([]);
    h.clock.pass(1);
    expect(h.logged).toEqual([{ unknown: 1000, noSession: 1, tooMany: 0 }]);
    h.clock.pass(600_000);
    expect(h.logged).toHaveLength(1);
    h.say({ event: 'Zebra' });
    h.clock.pass(60_000);
    expect(h.logged[1]).toEqual({ unknown: 1, noSession: 0, tooMany: 0 });
    expect(h.heard).toEqual([]);
    expect(h.changes).toBe(0);
  });
});

it('only counts a trial', () => {
  const h = hub();
  h.there.add('a');
  expect(h.say({ harness: 'test' })).toEqual(taken);
  expect(h.say({ harness: 'test', event: 'try', sessionId: null })).toEqual(
    taken
  );
  expect(h.events.trials).toBe(2);
  expect(h.asked).toBe(0);
  expect(h.clock.timers.size).toBe(0);
});

it('leaves no timer and nothing that waits when the hub stops', () => {
  const h = hub();
  h.there.add('b');
  h.say();
  h.say({ sessionId: 'b' });
  h.say({ event: 'Zebra' });
  expect(h.clock.timers.size).toBe(3);
  h.events.stop();
  expect(h.clock.timers.size).toBe(0);
  h.there.add('a');
  h.events.lookAgain();
  expect(h.heard.map(([id]) => id)).toEqual(['b']);
});
