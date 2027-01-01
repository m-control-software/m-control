import type { ObservedSession } from '@m-control/agents';
import { describe, expect, it } from 'vitest';
import { Board } from '../src/app/board';
import { ShownSessions } from '../src/app/sessions';
import { HUB, idOf, sessionOf } from './entities';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const NOON = Date.parse('2026-12-31T12:00:00Z');

/** Both clocks and the timers. Only the test moves them. */
class Clock {
  wallNow = NOON;
  elapsedNow = 0;
  timers = new Map<object, { at: number; act: () => void }>();
  wall = () => this.wallNow;
  elapsed = () => this.elapsedNow;
  after = (ms: number, act: () => void) => {
    const timer = {};
    this.timers.set(timer, { at: this.elapsedNow + ms, act });
    return () => void this.timers.delete(timer);
  };
  pass(ms: number): void {
    const end = this.elapsedNow + ms;
    const next = () =>
      [...this.timers]
        .filter(([, { at }]) => at <= end)
        .sort(([, a], [, b]) => a.at - b.at)[0];
    for (let due = next(); due; due = next()) {
      const [timer, { at, act }] = due;
      this.timers.delete(timer);
      this.move(at - this.elapsedNow);
      act();
    }
    this.move(end - this.elapsedNow);
  }
  private move(ms: number): void {
    this.wallNow += ms;
    this.elapsedNow += ms;
  }
}

/** The sources, as far as the hub asks them. A test says what they show. */
class Sources {
  list: ObservedSession[] = [];
  dismissed: string[] = [];
  sessions = () => this.list;
  dismiss = (id: string) => {
    this.dismissed.push(id);
    this.list = this.list.filter((s) => s.id !== id);
    return true;
  };
}

function hub() {
  const clock = new Clock();
  const sources = new Sources();
  const board = new Board();
  const puts: string[] = [];
  const notShown: { pid: number | null; error: unknown }[] = [];
  const shown = new ShownSessions({
    sources,
    clock,
    board: {
      putSession: (s) => {
        puts.push(s.id);
        board.putSession(s);
      },
      removeSession: (...ids) => board.removeSession(...ids),
    },
    onNotShown: (pid, error) => notShown.push({ pid, error }),
  });
  /** A session, as a read has just found it. */
  const see = (n = 1, change: Partial<ObservedSession> = {}) => {
    const now: ObservedSession = {
      ...sessionOf(n),
      status: 'idle',
      openRequests: 0,
      pid: 100 + n,
      readAt: new Date(clock.wall()).toISOString(),
      ...change,
    };
    sources.list = [...sources.list.filter((s) => s.id !== now.id), now];
  };
  return {
    clock,
    sources,
    board,
    puts,
    notShown,
    shown,
    see,
    /** A read that found this. */
    read: (n?: number, change?: Partial<ObservedSession>) => {
      see(n, change);
      shown.update();
    },
    tiles: () => board.all('sessions'),
    statuses: () => board.all('sessions').map((s) => s.status),
  };
}

describe('a session that is read', () => {
  it('is on the board right after the read, and stays on this machine', () => {
    const h = hub();
    h.read();
    expect(h.tiles()).toEqual([
      expect.objectContaining({
        id: idOf(1),
        hubId: HUB,
        status: 'idle',
        sensitivity: 'local-only',
      }),
    ]);
    // Neither is for a client.
    expect(h.tiles()[0]).not.toHaveProperty('pid');
    expect(h.tiles()[0]).not.toHaveProperty('openRequests');
  });

  it.each([
    [{ status: 'working' }],
    [{ verified: false }],
    [{ project: 'other' }],
    [{ title: 'other' }],
    [{ statusSince: '2026-12-31T11:00:00.000Z' }],
  ] as const)('is told at once when it changes: %j', (change) => {
    const h = hub();
    h.read();
    h.clock.pass(SECOND);
    h.read(1, change);
    expect(h.puts).toHaveLength(2);
    expect(h.tiles()[0]).toMatchObject({
      ...change,
      readAt: '2026-12-31T12:00:01.000Z',
    });
  });

  it('is not told again for a new reading time, but every 5 s', () => {
    const h = hub();
    h.read();
    for (let second = 1; second <= 11; second++) {
      h.clock.pass(SECOND);
      h.read();
    }
    // At 0, 5 and 10.
    expect(h.puts).toHaveLength(3);
    expect(h.tiles()[0].readAt).toBe('2026-12-31T12:00:10.000Z');
  });

  it('counts the 5 s from the last time that it was told', () => {
    const h = hub();
    h.read();
    h.clock.pass(4 * SECOND);
    h.read(1, { status: 'working' });
    h.clock.pass(4 * SECOND);
    h.read(1, { status: 'working' });
    expect(h.puts).toHaveLength(2);
    h.clock.pass(SECOND);
    h.read(1, { status: 'working' });
    expect(h.puts).toHaveLength(3);
  });

  it('is not told again when nothing was read', () => {
    const h = hub();
    h.shown.start();
    h.read();
    h.clock.pass(MINUTE);
    expect(h.puts).toHaveLength(1);
  });

  it('is 14,400 messages in an hour for twenty, after the first of each', () => {
    const h = hub();
    let messages = 0;
    h.board.listen(() => (messages += 1));
    const twenty = Array.from({ length: 20 }, (_, i) => i + 1);
    for (let second = 0; second <= 3600; second++) {
      for (const n of twenty) h.see(n);
      h.shown.update();
      for (const { readAt } of h.tiles())
        expect(h.clock.wall() - Date.parse(readAt)).toBeLessThanOrEqual(
          6 * SECOND
        );
      h.clock.pass(SECOND);
    }
    expect(messages).toBe(14_400 + 20);
    // The board checks only what is told.
    expect(h.puts).toHaveLength(messages);
  });

  it('gets old within a second, without a read', () => {
    const h = hub();
    h.shown.start();
    h.read();
    h.clock.pass(300);
    h.see(1, {
      status: 'stale',
      lastStatus: 'idle',
      readAt: '2026-12-31T12:00:00.000Z',
    });
    h.clock.pass(SECOND);
    expect(h.statuses()).toEqual(['stale']);
  });

  it('is gone when the sources have another one in its place', () => {
    const h = hub();
    h.read(1, { status: 'unknown' });
    h.sources.list = [];
    h.read(2);
    expect(h.tiles().map(({ id }) => id)).toEqual([idOf(2)]);
    expect(h.sources.dismissed).toEqual([]);
  });
});

describe('a session that has ended', () => {
  const ends = (h: ReturnType<typeof hub>) => {
    h.shown.start();
    h.read(1, { status: 'working' });
    h.clock.pass(SECOND);
    h.read(1, { status: 'ended' });
  };

  it('is told once, and is gone after five minutes', () => {
    const h = hub();
    ends(h);
    expect(h.statuses()).toEqual(['ended']);
    h.clock.pass(5 * MINUTE - 1);
    expect(h.statuses()).toEqual(['ended']);
    expect(h.puts).toHaveLength(2);
    h.clock.pass(1);
    expect(h.statuses()).toEqual([]);
    expect(h.sources.dismissed).toEqual([idOf(1)]);
    h.clock.pass(5 * MINUTE);
    expect(h.puts).toHaveLength(2);
  });

  it('is gone also when the machine slept, and when the clock was set back', () => {
    const slept = hub();
    ends(slept);
    slept.clock.wallNow += 5 * MINUTE;
    slept.clock.pass(SECOND);
    expect(slept.statuses()).toEqual([]);

    const back = hub();
    ends(back);
    back.clock.wallNow -= 60 * MINUTE;
    back.clock.pass(5 * MINUTE);
    expect(back.statuses()).toEqual([]);
  });

  it('is gone at once when it was never more than starting', () => {
    const h = hub();
    h.read(1, { status: 'starting' });
    expect(h.statuses()).toEqual(['starting']);
    // Also when its file went some time before its process.
    h.read(1, { status: 'stale', lastStatus: 'starting' });
    h.read(1, { status: 'ended' });
    expect(h.statuses()).toEqual([]);
    expect(h.sources.dismissed).toEqual([idOf(1)]);
    expect(h.puts).toHaveLength(2);
  });

  it.each([
    ['unknown', [{ status: 'unknown' }]],
    ['starting and then idle', [{ status: 'starting' }, { status: 'idle' }]],
    ['idle and then starting', [{ status: 'idle' }, { status: 'starting' }]],
  ] as const)('has its five minutes when it was %s', (_what, before) => {
    const h = hub();
    h.shown.start();
    for (const change of before) h.read(1, change);
    h.read(1, { status: 'ended' });
    expect(h.statuses()).toEqual(['ended']);
    h.clock.pass(5 * MINUTE);
    expect(h.statuses()).toEqual([]);
  });
});

describe('the board', () => {
  it('keeps what somebody else put there', () => {
    const h = hub();
    h.board.putSession(sessionOf(9));
    h.read();
    h.sources.list = [];
    h.shown.update();
    expect(h.tiles().map(({ id }) => id)).toEqual([idOf(9)]);
  });

  it('refuses one session: told once with its PID, and the others are shown', () => {
    const h = hub();
    h.see(1);
    h.see(2, { project: '' });
    h.see(3);
    h.shown.update();
    h.clock.pass(SECOND);
    h.read(2, { project: '', status: 'working' });
    h.clock.pass(MINUTE);
    h.read(2, { project: '' });
    expect(h.tiles().map(({ id }) => id)).toEqual([idOf(1), idOf(3)]);
    expect(h.notShown).toEqual([{ pid: 102, error: expect.any(Error) }]);
    h.read(2);
    expect(h.tiles()).toHaveLength(3);
  });

  it('does not keep the last good state of one that it refuses now', () => {
    const h = hub();
    h.read();
    h.read(1, { project: '' });
    expect(h.tiles()).toEqual([]);
  });
});

it('stops, and has no timer left', () => {
  const h = hub();
  h.shown.start();
  h.clock.pass(10 * SECOND);
  expect(h.clock.timers.size).toBe(1);
  h.shown.stop();
  expect(h.clock.timers.size).toBe(0);
  h.read();
  expect(h.tiles()).toEqual([]);
});
