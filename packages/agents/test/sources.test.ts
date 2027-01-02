import { MControlError } from '@m-control/core';
import { describe, expect, it } from 'vitest';
import {
  type Fault,
  type Found,
  type HeldSession,
  type Source,
  Sources,
} from '../src/index';
import { FakeClock } from './fake-clock';
import {
  at,
  EIGHT,
  found,
  HUB,
  LATER,
  notRead,
  reading,
  request,
} from './readings';

type Read = Source['read'];

const never = () => new Promise<Found>(() => {});
const permission = reading({ requests: [request()] });

const source = (change: Partial<Source> = {}): Source => ({
  name: 'claude at home',
  agent: 'claude',
  profile: 'home',
  label: null,
  kind: 'registry',
  perProcess: 'one',
  everyMs: 2000,
  limitMs: 5000,
  freshMs: 10_000,
  read: async () => found([permission]),
  ...change,
});

/** A source that is always well, with another session. */
const other = (): Source & { reads: number } => {
  const it = source({
    name: 'codex',
    agent: 'codex',
    kind: 'hooks',
    read: async () => {
      other.reads += 1;
      return found([reading({ pid: 99, startTime: LATER, turn: 'running' })]);
    },
  });
  const other = { ...it, reads: 0 };
  return other;
};

function hub(...sources: Source[]) {
  const clock = new FakeClock();
  const faults: Fault[] = [];
  const all = new Sources({
    hubId: HUB,
    sources,
    clock,
    onFault: (fault) => faults.push(fault),
  });
  return {
    clock,
    faults,
    all,
    state: (n = 0) => {
      const { state, since, reason } = all.states()[n];
      return { state, since, reason };
    },
    shown: () => all.sessions().map((s) => `${s.agent} ${s.status}`),
  };
}

/** Answers with one after the other, and then with the last one again. */
const inTurn = (...answers: Read[]): Read => {
  let n = 0;
  return (...given) => answers[Math.min(n++, answers.length - 1)](...given);
};
const good: Read = async () => found([permission]);
const bad: Read = () => Promise.reject(new Error('EACCES: /home/someone'));

describe('the sources that are well', () => {
  it('says nothing before the first read has ended', async () => {
    const h = hub(source({ read: never }));
    expect(h.state()).toEqual({ state: null, since: null, reason: null });
    h.all.start();
    await h.clock.pass(4999);
    expect(h.state()).toEqual({ state: null, since: null, reason: null });
    expect(h.all.sessions()).toEqual([]);
  });

  it('reads each source at once and then as often as it says', async () => {
    const began: number[] = [];
    const h = hub(
      source({
        everyMs: 3000,
        read: async () => {
          began.push(h.clock.elapsed() - 5000);
          return found([]);
        },
      })
    );
    h.all.start();
    await h.clock.pass(9000);
    expect(began).toEqual([0, 3000, 6000, 9000]);
  });

  it('starts once, however often it is told to', async () => {
    const one = other();
    const h = hub(one);
    h.all.start();
    h.all.start();
    await h.clock.pass(2000);
    expect(one.reads).toBe(2);
  });

  it('tells the sessions and the state of every source', async () => {
    const h = hub(source(), other());
    h.all.start();
    await h.clock.pass(2000);
    expect(h.shown()).toEqual(['claude awaiting-permission', 'codex working']);
    expect(h.all.sessions().map((s) => s.statusSource)).toEqual([
      'registry',
      'hooks',
    ]);
    expect(h.all.states()).toEqual([
      {
        name: 'claude at home',
        agent: 'claude',
        profile: 'home',
        kind: 'registry',
        state: 'ok',
        since: at('08:00:00'),
        reason: null,
      },
      {
        name: 'codex',
        agent: 'codex',
        profile: 'home',
        kind: 'hooks',
        state: 'ok',
        since: at('08:00:00'),
        reason: null,
      },
    ]);
    expect(h.faults).toEqual([]);
  });

  it('has the time at which a read began, and not at which it ended', async () => {
    const h = hub(
      source({
        read: () =>
          new Promise((done) =>
            h.clock.after(1500, () => done(found([permission])))
          ),
      })
    );
    h.all.start();
    await h.clock.pass(1500);
    expect(h.all.sessions()[0].readAt).toBe(at('08:00:00'));
  });

  it('asks about the sessions that it holds, and not about ended ones', async () => {
    const asked: (readonly HeldSession[])[] = [];
    const h = hub(
      source({
        read: async (_signal, held) => {
          asked.push(held);
          return asked.length < 3
            ? found([permission])
            : found([], {
                missing: held.map(({ id }) => ({ id, process: 'gone' })),
              });
        },
      })
    );
    h.all.start();
    await h.clock.pass(6000);
    const [{ id }] = h.all.sessions();
    const held = {
      id,
      pid: 12,
      startTime: permission.startTime,
      agentId: 'a',
    };
    expect(asked).toEqual([[], [held], [held], []]);
    expect(h.shown()).toEqual(['claude ended']);
  });

  it('stops showing an ended session when the hub says so', async () => {
    const h = hub(
      other(),
      source({
        read: inTurn(good, async () =>
          found([{ ...permission, process: 'gone' }])
        ),
      })
    );
    h.all.start();
    await h.clock.pass(2000);
    const [lives, ended] = h.all.sessions();
    expect(h.all.dismiss(lives.id)).toBe(false);
    expect(h.all.dismiss(ended.id)).toBe(true);
    await h.clock.pass(4000);
    expect(h.shown()).toEqual(['codex working']);
  });
});

describe('a source that fails, next to one that is well', () => {
  const throws: Read = () => {
    throw new Error('at once');
  };
  const nonsense = (async () => ({ sessions: [] })) as unknown as Read;

  it.each<[string, Read, string]>([
    ['never answers', never, 'late'],
    ['throws', throws, 'threw'],
    ['fails', bad, 'threw'],
    ['gives something else', nonsense, 'invalid'],
  ])('%s: only its own sessions get old', async (_what, read, reason) => {
    const well = other();
    const h = hub(source({ read: inTurn(good, read) }), well);
    h.all.start();
    await h.clock.pass(9000);
    expect(h.state()).toEqual({
      state: 'failed',
      since: at('08:00:02'),
      reason,
    });
    // It keeps what it showed, with the time of the last good reading.
    expect(h.all.sessions()).toMatchObject([
      {
        status: 'awaiting-permission',
        readAt: at('08:00:00'),
        openRequests: 1,
      },
      { status: 'working', readAt: at('08:00:08') },
    ]);
    await h.clock.pass(3000);
    expect(h.all.sessions()).toMatchObject([
      { status: 'stale', lastStatus: 'awaiting-permission' },
      { status: 'working', readAt: at('08:00:12') },
    ]);
    expect(well.reads).toBe(7);
    expect(h.state(1).state).toBe('ok');
    expect(h.faults).toMatchObject([{ source: 'claude at home', reason }]);
  });

  it('counts as failed after its limit, and not before', async () => {
    const h = hub(source({ read: never }));
    h.all.start();
    await h.clock.pass(4999);
    expect(h.state().state).toBeNull();
    await h.clock.pass(1);
    expect(h.state()).toEqual({
      state: 'failed',
      since: at('08:00:00'),
      reason: 'late',
    });
  });

  it('is well again with the next good read, and tells the next fault', async () => {
    const h = hub(source({ read: inTurn(bad, bad, good, bad, good) }));
    h.all.start();
    await h.clock.pass(3000);
    expect(h.state().since).toBe(at('08:00:00'));
    await h.clock.pass(1000);
    expect(h.state()).toEqual({
      state: 'ok',
      since: at('08:00:04'),
      reason: null,
    });
    await h.clock.pass(2000);
    expect(h.state()).toMatchObject({
      state: 'failed',
      since: at('08:00:06'),
    });
    await h.clock.pass(4000);
    expect(h.state()).toMatchObject({ state: 'ok', since: at('08:00:08') });
    expect(h.faults).toHaveLength(2);
  });

  it('has failed since the first of several, also with another reason', async () => {
    const h = hub(source({ read: inTurn(bad, bad, nonsense, bad) }));
    h.all.start();
    await h.clock.pass(4000);
    expect(h.state()).toEqual({
      state: 'failed',
      since: at('08:00:00'),
      reason: 'invalid',
    });
    await h.clock.pass(10_000);
    // Each time that its state changed, and not for each of the 8 reads.
    expect(h.faults.map((f) => f.reason)).toEqual([
      'threw',
      'invalid',
      'threw',
    ]);
  });

  it('gives the error to the function of the hub, and to nobody else', async () => {
    const h = hub(source({ read: bad }));
    h.all.start();
    await h.clock.pass(0);
    expect(h.faults).toEqual([
      {
        source: 'claude at home',
        reason: 'threw',
        pid: null,
        field: null,
        error: new Error('EACCES: /home/someone'),
      },
    ]);
    expect(JSON.stringify(h.all.states())).not.toContain('EACCES');
  });
});

describe('an answer that is too large', () => {
  // Counted before anything is looked at, so the same one again and again is enough.
  const HUGE = 200_000;
  const sessions = (n: number) => Array(n).fill(reading({ pid: 13 }));
  const requests = (n: number) =>
    reading({ requests: Array(n).fill(request()) });
  const missing = (n: number) => Array(n).fill({ id: 'x', process: null });

  it.each<[string, () => Found]>([
    ['sessions', () => found(sessions(1001))],
    ['a huge list of sessions', () => found(sessions(HUGE))],
    ['requests', () => found([requests(1000)])],
    ['a huge list of requests', () => found([requests(HUGE)])],
    [
      'entries that were not read',
      () => found([], { notRead: Array(1001).fill(notRead()) }),
    ],
    [
      'both together',
      () => found(sessions(500), { notRead: Array(501).fill(notRead()) }),
    ],
    ['missing ones', () => found([], { missing: missing(1002) })],
    [
      'missing ones without its agent',
      () => ({ absent: true, missing: missing(HUGE) }),
    ],
  ])('%s: it is invalid, and stops nobody', async (_what, answer) => {
    const h = hub(
      source({ read: inTurn(good, async () => answer(), good) }),
      other()
    );
    h.all.start();
    await h.clock.pass(2000);
    expect(h.state()).toMatchObject({ state: 'failed', reason: 'invalid' });
    expect(h.faults).toMatchObject([
      {
        reason: 'invalid',
        error: {
          code: 'AGENT_SOURCE_INVALID',
          message: expect.stringMatching(/1000.*read\(\)/),
        },
      },
    ]);
    expect(h.shown()).toEqual(['claude awaiting-permission', 'codex working']);
    await h.clock.pass(2000);
    expect(h.state().state).toBe('ok');
  });

  it('is not one that names what it was asked about, on top of 1000', async () => {
    const read: Read = async (_signal, held) =>
      found([permission], {
        missing: held.length > 0 ? missing(1000 + held.length) : [],
      });
    const h = hub(source({ read }));
    h.all.start();
    await h.clock.pass(2000);
    expect(h.state().state).toBe('ok');
  });
});

describe('a function for the faults that throws', () => {
  const broken = (...all: Source[]) => {
    const clock = new FakeClock();
    let calls = 0;
    const sources = new Sources({
      hubId: HUB,
      sources: all,
      clock,
      onFault: () => {
        calls += 1;
        throw new Error('the disk is full');
      },
    });
    sources.start();
    return { clock, sources, calls: () => calls };
  };

  it.each<[string, Read, string]>([
    ['throws', bad, 'threw'],
    ['never answers', never, 'late'],
    ['gives nonsense', (async () => 1) as unknown as Read, 'invalid'],
  ])(
    'for a source that %s: only that one has failed',
    async (_what, read, reason) => {
      const { clock, sources } = broken(source({ read }), other());
      await clock.pass(6000);
      expect(sources.states()).toMatchObject([
        { state: 'failed', reason, since: at('08:00:00') },
        { state: 'ok' },
      ]);
      expect(sources.sessions()).toMatchObject([
        { agent: 'codex', status: 'working' },
      ]);
    }
  );

  it('for one entry: the source has failed until the fault can be told', async () => {
    const read: Read = async () =>
      found([permission], { notRead: [notRead({ pid: 13 })] });
    const { clock, sources, calls } = broken(source({ read }), other());
    await clock.pass(4000);
    expect(sources.states()).toMatchObject([
      { state: 'failed', reason: 'threw', since: at('08:00:00') },
      { state: 'ok' },
    ]);
    // Tried again with every read. The sessions were read all the same.
    expect(calls()).toBe(3);
    expect(sources.sessions()[0]).toMatchObject({
      status: 'awaiting-permission',
      readAt: at('08:00:04'),
    });
  });
});

describe('a read that is still open', () => {
  it('is not joined by a second one, before its limit and after it', async () => {
    let reads = 0;
    const read = () => {
      reads += 1;
      return never();
    };
    const h = hub(source({ read }));
    h.all.start();
    await h.clock.pass(60_000);
    expect(reads).toBe(1);
    expect(h.state()).toEqual({
      state: 'failed',
      since: at('08:00:00'),
      reason: 'late',
    });
    expect(h.faults).toHaveLength(1);
  });

  it('does not count as failed when it is only slower than the next one is due', async () => {
    let end = () => {};
    const slow: Read = () =>
      new Promise((done) => (end = () => done(found([permission]))));
    const h = hub(source({ read: slow }));
    h.all.start();
    await h.clock.pass(4500);
    expect(h.state().state).toBeNull();
    end();
    await h.clock.pass(0);
    expect(h.state().state).toBe('ok');
    expect(h.shown()).toEqual(['claude awaiting-permission']);
  });

  it('is told to stop at its limit', async () => {
    const signals: AbortSignal[] = [];
    const read: Read = (signal) => {
      signals.push(signal);
      return signals.length === 1 ? good(signal, []) : never();
    };
    const h = hub(source({ read }));
    h.all.start();
    await h.clock.pass(6999);
    expect(signals.map((s) => s.aborted)).toEqual([false, false]);
    await h.clock.pass(1);
    expect(signals.map((s) => s.aborted)).toEqual([false, true]);
  });

  it('gives nothing when it answers after its limit, and then it is read again', async () => {
    let answer = (_what: Found) => {};
    const h = hub(
      source({
        read: inTurn(() => new Promise((done) => (answer = done)), good),
      })
    );
    h.all.start();
    await h.clock.pass(5500);
    answer(found([permission]));
    await h.clock.pass(400);
    expect(h.all.sessions()).toEqual([]);
    expect(h.state()).toMatchObject({ state: 'failed', reason: 'late' });
    await h.clock.pass(100);
    expect(h.state()).toMatchObject({ state: 'ok', since: at('08:00:06') });
    expect(h.all.sessions()[0].readAt).toBe(at('08:00:06'));
  });

  it('says nothing new when it fails after its limit', async () => {
    let fail = (_error: Error) => {};
    const h = hub(
      source({
        read: inTurn(
          () => new Promise((_done, failed) => (fail = failed)),
          never
        ),
      })
    );
    h.all.start();
    await h.clock.pass(5000);
    fail(new Error('aborted'));
    await h.clock.pass(500);
    expect(h.state().reason).toBe('late');
    expect(h.faults).toHaveLength(1);
  });

  it('is late too when its answer comes before the timer could run', async () => {
    let answer = (_what: Found) => {};
    const h = hub(
      source({ read: () => new Promise((done) => (answer = done)) })
    );
    h.all.start();
    await h.clock.pass(1000);
    h.clock.busy(4001);
    answer(found([permission]));
    await h.clock.pass(0);
    expect(h.all.sessions()).toEqual([]);
    expect(h.state().reason).toBe('late');
    expect(h.faults).toHaveLength(1);
  });

  it('counts when it answers at the last moment', async () => {
    const h = hub(
      source({
        read: () =>
          new Promise((done) =>
            h.clock.after(4999, () => done(found([permission])))
          ),
      })
    );
    h.all.start();
    await h.clock.pass(5000);
    expect(h.state().state).toBe('ok');
  });

  it('answers only once, and cannot change its answer', async () => {
    const answer = [permission];
    const twice = {
      then(done: (what: Found) => void) {
        done(found(answer));
        answer.push(reading({ pid: 13 }));
        done(found([]));
      },
    } as unknown as Promise<Found>;
    const h = hub(source({ read: inTurn(() => twice, never) }));
    h.all.start();
    await h.clock.pass(100);
    answer.length = 0;
    await h.clock.pass(100);
    expect(h.shown()).toContain('claude awaiting-permission');
  });
});

describe('a source without its agent', () => {
  it('is not set up, and not failed', async () => {
    const absent: Read = async () => ({ absent: true, missing: [] });
    const h = hub(source({ read: inTurn(absent, absent, good, absent) }));
    h.all.start();
    await h.clock.pass(3000);
    expect(h.state()).toEqual({
      state: 'absent',
      since: at('08:00:00'),
      reason: null,
    });
    await h.clock.pass(4000);
    // Nothing ends because a folder is not there.
    expect(h.state()).toMatchObject({ state: 'absent', since: at('08:00:06') });
    expect(h.shown()).toEqual(['claude awaiting-permission']);
    expect(h.faults).toEqual([]);
  });
});

describe('one session that cannot be read', () => {
  it('is told once, for as long as it is so, and the source is well', async () => {
    const broken: Read = async () =>
      found([permission], { notRead: [notRead({ pid: 13 })] });
    const unnamed: Read = async () =>
      found([permission, reading({ pid: null, agentId: null })]);
    const h = hub(
      source({ read: inTurn(broken, broken, unnamed, good, broken) })
    );
    h.all.start();
    await h.clock.pass(2000);
    expect(h.state().state).toBe('ok');
    expect(h.shown()).toEqual(['claude awaiting-permission', 'claude unknown']);
    const fault = {
      source: 'claude at home',
      reason: 'unreadable',
      pid: 13,
      field: null,
      error: null,
    };
    expect(h.faults).toEqual([fault]);
    await h.clock.pass(2000);
    expect(h.faults).toEqual([
      fault,
      { ...fault, reason: 'unnamed', pid: null },
    ]);
    await h.clock.pass(10_000);
    expect(h.faults).toHaveLength(3);
  });
});

describe('the clocks', () => {
  const HOUR = 3_600_000;

  it.each([
    ['set back', (clock: FakeClock) => clock.set(-HOUR / 2)],
    ['set forward', (clock: FakeClock) => clock.set(HOUR / 2)],
    ['stopped by sleep', (clock: FakeClock) => clock.sleep(HOUR)],
  ])('%s: old at once, and right with the next read', async (_what, change) => {
    const h = hub(source());
    h.all.start();
    await h.clock.pass(1000);
    change(h.clock);
    expect(h.shown()).toEqual(['claude stale']);
    await h.clock.pass(1000);
    expect(h.shown()).toEqual(['claude awaiting-permission']);
  });

  it('set back, and the source stops answering: old in time', async () => {
    const h = hub(source({ read: inTurn(good, good, never) }));
    h.all.start();
    await h.clock.pass(1000);
    h.clock.set(-HOUR / 2);
    await h.clock.pass(1000 + 10_000);
    expect(h.shown()).toEqual(['claude awaiting-permission']);
    await h.clock.pass(1);
    expect(h.shown()).toEqual(['claude stale']);
  });
});

describe('the end of the hub', () => {
  it('leaves no timer, stops what is open and takes nothing more', async () => {
    let signal: AbortSignal | undefined;
    let answer = (_what: Found) => {};
    const well = other();
    const h = hub(
      source({
        read: (given) => {
          signal = given;
          return new Promise((done) => (answer = done));
        },
      }),
      well
    );
    h.all.start();
    await h.clock.pass(1000);
    h.all.stop();
    expect(signal?.aborted).toBe(true);
    expect(h.clock.waiting).toBe(0);
    answer(found([permission]));
    await h.clock.pass(60_000);
    expect(h.shown()).toEqual(['codex stale']);
    h.all.start();
    await h.clock.pass(2000);
    expect(well.reads).toBe(1);
    expect(h.faults).toEqual([]);
  });
});

describe('what is refused', () => {
  it.each(['everyMs', 'limitMs', 'freshMs'] as const)(
    'a source without a usable %s',
    (number) => {
      for (const value of [undefined, 0, -1, NaN, Infinity, 2 ** 31, '5'])
        expect(() => hub(source({ [number]: value })), String(value)).toThrow(
          new RegExp(`claude at home.*${number}.*milliseconds`, 's')
        );
    }
  );

  it('a number that no timer takes, and not the largest one', () => {
    const longest = 2 ** 31 - 1;
    expect(() => hub(source({ freshMs: longest }))).not.toThrow();
    expect(() => hub(source({ freshMs: longest + 1 }))).toThrow(/freshMs/);
  });

  it('a reading that would be old before the next one can be there', () => {
    const numbers = { everyMs: 2000, limitMs: 5000 };
    for (const freshMs of [1, 5000, 6999, 7000])
      expect(() => hub(source({ ...numbers, freshMs })), `${freshMs}`).toThrow(
        /claude at home.*freshMs.*7000 ms.*larger than 7000/s
      );
    expect(() => hub(source({ ...numbers, freshMs: 7001 }))).not.toThrow();
  });

  it('a second source for the same agent and profile', () => {
    expect(() => hub(source(), source({ name: 'its log' }))).toThrow(
      /claude at home.*its log.*claude.*home/s
    );
    expect(() =>
      hub(source(), source({ profile: 'work' }), source({ agent: 'codex' }))
    ).not.toThrow();
  });

  it('with an error of core', () => {
    for (const refused of [
      () => hub(source(), source()),
      () => hub(source({ everyMs: 0 })),
      () => hub(source({ freshMs: 1 })),
    ]) {
      expect(refused).toThrow(MControlError);
      expect(refused).toThrow(
        expect.objectContaining({ code: 'AGENT_SOURCE_INVALID' })
      );
    }
  });
});

describe('whoever runs the sources', () => {
  /** What was shown each time when it was told, and what it throws then. */
  function told(read: Read, onTold: () => void = () => {}) {
    const clock = new FakeClock();
    const faults: Fault[] = [];
    const heard: { at: number; shown: string[] }[] = [];
    const all: Sources = new Sources({
      hubId: HUB,
      sources: [source({ read })],
      clock,
      onFault: (fault) => faults.push(fault),
      onRead: () => {
        heard.push({
          at: clock.elapsed() - 5000,
          shown: all.sessions().map((s) => s.status),
        });
        onTold();
      },
    });
    all.start();
    return { clock, faults, heard, all };
  }

  it('is told right after each read that was taken', async () => {
    const h = told(
      inTurn(async () => found([reading({ turn: 'running' })]), good)
    );
    await h.clock.pass(2000);
    expect(h.heard).toEqual([
      { at: 0, shown: ['working'] },
      { at: 2000, shown: ['awaiting-permission'] },
    ]);
  });

  it('is told once after one that failed, and nothing has changed', async () => {
    const h = told(inTurn(good, bad));
    await h.clock.pass(2000);
    expect(h.heard.map(({ at }) => at)).toEqual([0, 2000]);
    expect(h.heard[1].shown).toEqual(['awaiting-permission']);
  });

  it('is told once after one that was late, and not when it ends after that', async () => {
    let end = (_: Found) => {};
    const h = told(
      inTurn(
        () => new Promise((resolve) => (end = resolve)),
        () => never()
      )
    );
    await h.clock.pass(5000);
    expect(h.heard).toEqual([{ at: 5000, shown: [] }]);
    end(found([permission]));
    await h.clock.pass(500);
    expect(h.heard).toHaveLength(1);
  });

  it('is not told after a stop', async () => {
    let end = (_: Found) => {};
    const h = told(() => new Promise((resolve) => (end = resolve)));
    h.all.stop();
    end(found([permission]));
    await h.clock.pass(10_000);
    expect(h.heard).toEqual([]);
  });

  it('throws: the source has failed since then, told once, and is read as before', async () => {
    let isBroken = true;
    const error = new Error('the board is broken');
    const h = told(good, () => {
      if (isBroken) throw error;
    });
    await h.clock.pass(6000);
    expect(h.heard).toHaveLength(4);
    expect(h.all.states()[0]).toMatchObject({
      state: 'failed',
      reason: 'threw',
      since: at('08:00:00'),
    });
    expect(h.faults).toEqual([
      {
        source: 'claude at home',
        reason: 'threw',
        pid: null,
        field: null,
        error,
      },
    ]);
    isBroken = false;
    await h.clock.pass(2000);
    expect(h.all.states()[0]).toMatchObject({
      state: 'ok',
      since: at('08:00:08'),
    });
  });

  it('never makes two reads of one', async () => {
    let open = 0;
    let most = 0;
    const h = told(async () => {
      await null;
      most = Math.max(most, ++open);
      await new Promise<void>((resolve) => h.clock.after(3000, resolve));
      open -= 1;
      return found([permission]);
    });
    await h.clock.pass(20_000);
    expect(most).toBe(1);
    expect(h.heard.map(({ at }) => at)).toEqual([
      3000, 7000, 11_000, 15_000, 19_000,
    ]);
  });
});

describe('what a hook says', () => {
  const now = { wall: EIGHT, elapsed: 5000 };
  const asks = { is: 'asks', for: 'permission', adds: true } as const;
  const busy = (agentId: string, pid: number) =>
    source({
      name: `claude-${pid}`,
      profile: `profile ${pid}`,
      read: async () => found([reading({ turn: 'running', agentId, pid })]),
    });

  it('goes to the session of that agent with that id, in whatever profile, and shows at once', async () => {
    const h = hub(busy('a', 12), busy('b', 13), other());
    h.all.start();
    await h.clock.pass(0);
    expect(h.all.hear('claude', 'b', asks, now)).toBe(true);
    expect(h.shown()).toEqual([
      'claude working',
      'claude awaiting-permission',
      'codex working',
    ]);
  });

  it('goes to nobody when no session of that agent has the id', async () => {
    const h = hub(busy('b', 13), other());
    h.all.start();
    expect(h.all.hear('claude', 'b', asks, now)).toBe(false);
    await h.clock.pass(0);
    // `a` is the session of the other agent.
    expect(h.all.hear('claude', 'a', asks, now)).toBe(false);
    expect(h.shown()).toEqual(['claude working', 'codex working']);
  });
});
