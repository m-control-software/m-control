import { MControlError } from '@m-control/core';
import { describe, expect, it } from 'vitest';
import type { Found, HeldSession } from '../src/facts';
import { Sources } from '../src/index';
import { Patience } from '../src/patience';
import { MadeUp, says } from './made-up-files';
import { HUB, LATER, START } from './readings';

const SECOND = 1000;
const signal = new AbortController().signal;
const range = (n: number, from = 1) =>
  Array.from({ length: n }, (_, i) => i + from);

/** One read, whatever it waits for. */
async function readOnce(
  made: MadeUp,
  held: HeldSession[] = [],
  platform?: NodeJS.Platform
) {
  const found = made.source(platform).read(signal, held);
  let isOver = false;
  const end = () => (isOver = true);
  found.then(end, end);
  while (!isOver) await made.clock.pass(10);
  return found;
}
const pidsOf = (found: Found) =>
  found.absent
    ? 'absent'
    : {
        sessions: found.sessions.map(({ pid }) => pid),
        notRead: found.notRead.map(({ pid }) => pid),
      };
const held = (change: Partial<HeldSession> = {}): HeldSession => ({
  id: 'h',
  pid: 12,
  startTime: START,
  agentId: 'a',
  ...change,
});

describe('the folder', () => {
  it('is not there: nothing is set up, and it is found later', async () => {
    const made = new MadeUp();
    made.folder = null;
    const w = made.watched();
    expect(await w.after(0)).toEqual([]);
    expect(w.sources.states()[0]).toMatchObject({ state: 'absent' });
    expect(made.questions.flat()).toEqual([]);
    made.session(12);
    expect(await w.after(SECOND)).toEqual(['working']);
    expect(w.faults).toEqual([]);
  });

  it.each([
    [Object.assign(new Error('zebra'), { code: 'EACCES' }), 'EACCES'],
    [
      Object.assign(new Error('zebra'), { code: 'zebra' }),
      'AGENT_FOLDER_NOT_READ',
    ],
    [Object.assign(new Error('zebra'), { code: 5 }), 'AGENT_FOLDER_NOT_READ'],
    [null, 'AGENT_FOLDER_NOT_READ'],
  ])(
    'cannot be listed: a failed read, without the message',
    async (error, code) => {
      const made = new MadeUp();
      made.names = () => Promise.reject(error);
      const thrown = await readOnce(made).catch((err: unknown) => err);
      expect(thrown).toBeInstanceOf(MControlError);
      expect(thrown).toMatchObject({ code });
      expect(String(thrown)).toContain('config folder');
      expect(JSON.stringify(thrown) + String(thrown)).not.toContain('zebra');
      expect((thrown as Error).cause).toBeUndefined();
    }
  );

  it('has other files too, and none of them is opened', async () => {
    const made = new MadeUp();
    made.session(12);
    for (const name of [
      '12.abc.key',
      '12.json.tmp',
      'x12.json',
      'notes.json',
      '012.json',
      '0.json',
      '12345678901.json',
      '12.jsonx',
      '-12.json',
    ])
      made.folder![name] = says();
    expect(pidsOf(await readOnce(made))).toEqual({
      sessions: [12],
      notRead: [],
    });
    expect(made.opened).toEqual(['12.json']);
  });

  it('is read with the three times that the hub accepts', async () => {
    const made = new MadeUp();
    expect(made.source()).toMatchObject({
      name: 'claude',
      agent: 'claude',
      profile: 'default',
      label: null,
      kind: 'registry',
      perProcess: 'one',
      everyMs: 1000,
      limitMs: 5000,
      freshMs: 10_000,
    });
    expect(() => made.watched()).not.toThrow();
  });
});

describe('two profiles', () => {
  const SECOND_ONE = { name: 'claude-2', profile: 'abc', label: 'work' };
  /** One process has a file in both, which tells best whether they are kept apart. */
  const both = (second: Parameters<MadeUp['source']>[1] = SECOND_ONE) => {
    const usual = new MadeUp();
    const work = new MadeUp();
    work.clock = usual.clock;
    for (const made of [usual, work]) made.session(12);
    const sources = new Sources({
      hubId: HUB,
      sources: [usual.source(), work.source(undefined, second)],
      clock: usual.clock,
      onFault: () => {},
    });
    return { usual, work, sources };
  };

  it('have a session each, with its label and an id of its own', async () => {
    const { usual, sources } = both();
    sources.start();
    await usual.clock.pass(0);
    const [one, other] = sources.sessions();
    expect([one.profile, other.profile]).toEqual([null, 'work']);
    expect(one.id).not.toBe(other.id);

    const renamed = both({ ...SECOND_ONE, label: 'client' });
    renamed.sources.start();
    await renamed.usual.clock.pass(0);
    expect(renamed.sources.sessions()).toMatchObject([
      { id: one.id, profile: null },
      { id: other.id, profile: 'client' },
    ]);
  });

  it('cannot be one and the same', () => {
    expect(() => both({ ...SECOND_ONE, profile: 'default' })).toThrow(
      MControlError
    );
  });

  it('are read by themselves: one that never answers holds up nobody', async () => {
    const { usual, work, sources } = both();
    work.names = () => new Promise(() => {});
    sources.start();
    await usual.clock.pass(20 * SECOND);
    expect(usual.listings).toBe(21);
    expect(sources.states().map(({ state }) => state)).toEqual([
      'ok',
      'failed',
    ]);
    expect(sources.sessions()).toMatchObject([
      { status: 'working', profile: null },
    ]);
  });

  it('have their own logs: an answer in one says nothing in the other', async () => {
    const { usual, work, sources } = both();
    const chat = { sessionId: 'chat-one', startedAt: usual.clock.wall() - 9 };
    for (const made of [usual, work]) made.session(12, chat);
    sources.start();
    await usual.clock.pass(SECOND);
    const at = usual.clock.wall() + 100;
    usual.logs['chat-one'] = `${JSON.stringify({
      type: 'assistant',
      timestamp: new Date(at).toISOString(),
      message: { stop_reason: 'end_turn' },
    })}\n`;
    for (const made of [usual, work])
      made.session(12, { ...chat, status: 'idle', statusUpdatedAt: at });
    await usual.clock.pass(2 * SECOND);
    expect(sources.sessions().map(({ status }) => status)).toEqual([
      'done',
      'idle',
    ]);
  });
});

describe('a file', () => {
  it('gives the session of its process', async () => {
    const made = new MadeUp();
    made.session(12, { cwd: '/home/somebody' });
    const found = await readOnce(made);
    expect(found).toMatchObject({
      absent: false,
      sessions: [
        {
          pid: 12,
          startTime: START,
          process: 'running',
          turn: 'running',
          project: '~',
        },
      ],
      missing: [],
    });
  });

  it('is opened only when its process is there: 3 of 2,003', async () => {
    const made = new MadeUp();
    made.folder = Object.fromEntries(
      range(2000, 1000).map((pid) => [`${pid}.json`, says()])
    );
    for (const pid of [1, 2, 3]) made.session(pid);
    const w = made.watched();
    expect(await w.after(0)).toEqual(['working', 'working', 'working']);
    expect(made.opened).toEqual(['1.json', '2.json', '3.json']);
    expect(w.faults).toEqual([]);
  });

  it('is opened once a second, for as many reads as there are', async () => {
    const made = new MadeUp();
    made.folder = Object.fromEntries(
      range(500, 1000).map((pid) => [`${pid}.json`, says()])
    );
    for (const pid of range(20)) made.session(pid);
    const w = made.watched();
    expect(await w.after(59 * SECOND)).toHaveLength(20);
    expect(made.listings).toBe(60);
    expect(made.opened).toHaveLength(1200);
    expect(made.questions).toHaveLength(60);
    expect(made.questions.flat()).toHaveLength(1200);
  });

  it('is not opened when it is a link or a pipe, and nothing comes of it', async () => {
    const made = new MadeUp();
    made.session(12);
    made.running[13] = START;
    made.folder!['13.json'] = 'a link';
    expect(pidsOf(await readOnce(made))).toEqual({
      sessions: [12],
      notRead: [],
    });
    expect(made.opened).toEqual(['12.json']);
  });

  it('is not opened above 64 kB: there, and not read', async () => {
    const made = new MadeUp();
    const text = JSON.stringify(says());
    made.session(12);
    made.session(13);
    made.folder!['12.json'] = text.padEnd(64 * 1024);
    made.folder!['13.json'] = text.padEnd(64 * 1024 + 1);
    expect(pidsOf(await readOnce(made))).toEqual({
      sessions: [12],
      notRead: [13],
    });
    expect(made.opened).toEqual(['12.json']);
  });

  it('that goes away after the list is not listed', async () => {
    const made = new MadeUp();
    made.session(12);
    made.session(13);
    made.session(14);
    made.folder!['12.json'] = () => null;
    const look = made.look;
    made.look = async (name) => (name === '13.json' ? null : look(name));
    expect(pidsOf(await readOnce(made))).toEqual({
      sessions: [14],
      notRead: [],
    });
  });

  it('is tried once more after 50 ms when it is half a file', async () => {
    const made = new MadeUp();
    const times: number[] = [];
    made.session(12);
    made.folder!['12.json'] = () => {
      times.push(made.clock.elapsed());
      return times.length === 1 ? '{"status":' : JSON.stringify(says());
    };
    expect(pidsOf(await readOnce(made))).toEqual({
      sessions: [12],
      notRead: [],
    });
    expect(times[1] - times[0]).toBe(50);
  });

  it.each([
    ['half a file', () => '{"token":"zebra'],
    [
      'one that cannot be opened',
      () => Promise.reject(new Error('EACCES zebra')),
    ],
  ])('that stays %s costs one reading of one session', async (_what, bad) => {
    const made = new MadeUp();
    made.session(12);
    made.session(13, {
      status: 'waiting',
      waitingFor: 'permission prompt',
      sessionId: 'b',
    });
    const w = made.watched();
    expect(await w.after(0)).toEqual(['working', 'awaiting-permission']);
    made.opened = [];
    made.folder!['12.json'] = bad;
    expect(await w.after(SECOND + 100)).toEqual([
      'working',
      'awaiting-permission',
    ]);
    // Twice, and no third time.
    expect(made.opened).toEqual(['12.json', '12.json', '13.json']);
    const [first, second] = w.sources.sessions();
    expect(first.readAt < second.readAt).toBe(true);
    await w.after(5 * SECOND);
    expect(w.faults).toEqual([
      {
        source: 'claude',
        reason: 'unreadable',
        pid: 12,
        field: null,
        error: null,
      },
    ]);
    made.folder!['12.json'] = says();
    expect(await w.after(SECOND)).toEqual(['working', 'awaiting-permission']);
  });

  it('that was never read is shown as unknown', async () => {
    const made = new MadeUp();
    made.session(12);
    made.folder!['12.json'] = '';
    expect(await made.watched().after(100)).toEqual(['unknown']);
  });

  it('is one of 500 at the most', async () => {
    const made = new MadeUp();
    for (const pid of range(501))
      made.session(pid, {
        sessionId: String(pid),
        status: 'waiting',
        waitingFor: 'input needed',
      });
    const w = made.watched();
    expect(await w.after(0)).toHaveLength(500);
    expect(w.faults).toEqual([]);
  });
});

describe('a session that is held', () => {
  const missing = async (
    made: MadeUp,
    session: HeldSession,
    platform?: NodeJS.Platform
  ) => (await readOnce(made, [session], platform)).missing;

  it.each([
    ['is not there', undefined, START, 'gone'],
    ['has ended', 'ended', START, 'gone'],
    ['runs', START, START, 'running'],
    ['is another one', LATER, START, 'replaced'],
    ['has no start time', null, START, 'unchecked'],
    ['had no start time', START, null, 'unchecked'],
  ] as const)(
    'without its file, and its process %s',
    async (_what, now, startTime, process) => {
      const made = new MadeUp();
      if (now !== undefined) made.running[12] = now;
      expect(await missing(made, held({ startTime }))).toEqual([
        { id: 'h', process },
      ]);
      // Also when the whole folder is gone.
      made.folder = null;
      expect(await missing(made, held({ startTime }))).toEqual([
        { id: 'h', process },
      ]);
    }
  );

  it('without a process is not asked about', async () => {
    const made = new MadeUp();
    expect(await missing(made, held({ pid: null }))).toEqual([]);
    expect(made.questions.flat()).toEqual([]);
  });

  it('is not missing while its file is about it', async () => {
    const made = new MadeUp();
    made.session(12, { sessionId: 'b' });
    expect(await missing(made, held())).toEqual([]);
    expect(await missing(made, held({ agentId: null }))).toEqual([]);
    expect(
      await missing(made, held({ startTime: null, agentId: 'b' }))
    ).toEqual([]);
    expect(
      await missing(made, held({ startTime: null, agentId: null }))
    ).toEqual([]);
    made.session(12, { sessionId: 'b', procStart: undefined });
    expect(await missing(made, held())).toEqual([]);
    made.session(12, { sessionId: undefined });
    expect(await missing(made, held({ startTime: null }))).toEqual([]);
  });

  it('is replaced when its file is about another one', async () => {
    const made = new MadeUp();
    made.session(12, { procStart: LATER });
    const replaced = [{ id: 'h', process: 'replaced' }];
    expect(await missing(made, held())).toEqual(replaced);
    made.session(12, { sessionId: 'b' });
    expect(await missing(made, held({ startTime: null }))).toEqual(replaced);
  });

  it('is what its process is while its file cannot be read', async () => {
    const made = new MadeUp();
    made.session(12);
    made.folder!['12.json'] = '';
    expect(await missing(made, held())).toEqual([
      { id: 'h', process: 'running' },
    ]);
  });

  it('is gone, and not unknown, when it ends while it is asked about', async () => {
    const made = new MadeUp();
    made.session(12);
    made.running[13] = START;
    made.started = async (pids) => {
      expect(pids).toEqual([12, 13]);
      made.running = {};
      return new Map();
    };
    const found = await readOnce(made, [held({ id: 'i', pid: 13 })]);
    expect(found).toMatchObject({
      sessions: [{ pid: 12, process: 'gone' }],
      missing: [{ id: 'i', process: 'gone' }],
    });
  });

  it('is asked about once, with its file and only when it is there', async () => {
    const made = new MadeUp();
    made.session(12);
    await readOnce(made, [held(), held({ id: 'i', pid: 13 })]);
    expect(made.questions).toEqual([[12]]);
  });
});

describe('what a tile says', () => {
  it('a closed terminal: ended, and never old in between', async () => {
    const made = new MadeUp();
    made.session(12);
    const w = made.watched();
    await w.after(0);
    made.remove(12);
    expect(await w.after(SECOND)).toEqual(['working']);
    made.running = {};
    expect(await w.after(SECOND)).toEqual(['ended']);
  });

  it('a forced end: ended, although the file still says that it works', async () => {
    const made = new MadeUp();
    made.session(12);
    const w = made.watched();
    await w.after(0);
    made.running = {};
    expect(await w.after(SECOND)).toEqual(['ended']);
    expect(await w.after(60 * SECOND)).toEqual(['ended']);
  });

  it('a reused PID: ended, and it does not wait', async () => {
    const made = new MadeUp();
    made.session(12, { status: 'waiting', waitingFor: 'permission prompt' });
    const w = made.watched();
    expect(await w.after(0)).toEqual(['awaiting-permission']);
    made.running[12] = LATER;
    expect(await w.after(SECOND)).toEqual(['ended']);
  });

  it('files that killed sessions left behind: nothing', async () => {
    const made = new MadeUp();
    made.session(12);
    made.session(13);
    made.running = { 13: LATER };
    expect(await made.watched().after(5 * SECOND)).toEqual([]);
  });

  it('the file is gone and the process stays: as it was, and then old', async () => {
    const made = new MadeUp();
    made.session(12, { status: 'idle' });
    const w = made.watched();
    await w.after(0);
    made.remove(12);
    expect(await w.after(10 * SECOND)).toEqual(['idle']);
    expect(await w.after(1)).toEqual(['stale']);
  });

  it('a new chat: the same tile, with the time that it had', async () => {
    const made = new MadeUp();
    made.session(12, { status: 'idle' });
    const w = made.watched();
    await w.after(0);
    const [before] = w.sources.sessions();
    made.session(12, { status: 'idle', sessionId: 'b' });
    await w.after(SECOND);
    const now = w.sources.sessions();
    expect(now).toHaveLength(1);
    expect(now[0]).toMatchObject({
      id: before.id,
      statusSince: before.statusSince,
    });
  });

  it('a new chat, and the file has no start time: a new tile, and the old one has ended', async () => {
    const made = new MadeUp();
    made.session(12, { status: 'idle', procStart: undefined });
    const w = made.watched();
    expect(await w.after(0)).toEqual(['idle?']);
    made.session(12, {
      status: 'idle',
      procStart: undefined,
      sessionId: 'b',
    });
    expect((await w.after(SECOND)).sort()).toEqual(['ended', 'idle?']);
  });

  it('another kind of start time in every file on Windows: none ends', async () => {
    const made = new MadeUp();
    for (const pid of range(3)) made.session(pid, { procStart: '57033' });
    const w = made.watched('win32');
    expect(await w.after(20 * SECOND)).toEqual(Array(3).fill('working?'));
  });

  const dialog = { status: 'waiting', waitingFor: 'dialog open' };
  it.each([
    ['a menu in an idle session', 'idle', 'idle?'],
    ['a dialog in a turn', 'busy', 'awaiting-input?'],
  ])(
    '%s stays what it is for ten reads in a row',
    async (_what, before, is) => {
      const made = new MadeUp();
      made.session(12, { status: before });
      const w = made.watched();
      await w.after(0);
      made.session(12, dialog);
      for (let read = 0; read < 10; read++)
        expect(await w.after(SECOND)).toEqual([is]);
    }
  );

  it('two waits with a turn in between that nobody saw: since the second', async () => {
    const made = new MadeUp();
    const waits = (time: string) =>
      made.session(12, {
        status: 'waiting',
        waitingFor: 'permission prompt',
        statusUpdatedAt: Date.parse(time),
      });
    waits('2026-12-31T07:59:00Z');
    const w = made.watched();
    await w.after(0);
    waits('2026-12-31T07:59:30Z');
    await w.after(SECOND);
    expect(w.sources.sessions()[0]).toMatchObject({
      status: 'awaiting-permission',
      statusSince: '2026-12-31T07:59:30.000Z',
      openRequests: 1,
    });
  });

  it('a time that is none: no time, and the others are read', async () => {
    const made = new MadeUp();
    made.session(12, { statusUpdatedAt: 9e15 });
    made.session(13);
    const w = made.watched();
    expect(await w.after(0)).toEqual(['working', 'working']);
    expect(w.sources.sessions()[0].statusSince).toBeNull();
  });
});

describe('a file that hangs', () => {
  const HOUR = 3600 * SECOND;
  /** What hangs until it is let go. */
  const hanging = () => {
    let letGo = () => {};
    const hangs = new Promise<void>((resolve) => (letGo = resolve));
    return { hangs, letGo };
  };
  const waits = { status: 'waiting', waitingFor: 'permission prompt' };

  it('costs its own session, and a wait in another one is shown', async () => {
    const made = new MadeUp();
    for (const pid of [12, 13]) made.session(pid, { sessionId: `s-${pid}` });
    const w = made.watched();
    expect(await w.after(0)).toEqual(['working', 'working']);
    const { hangs, letGo } = hanging();
    made.hangs['12.json'] = hangs;
    await w.after(SECOND);
    made.session(13, { sessionId: 's-13', ...waits });
    expect(await w.after(3 * SECOND)).toEqual([
      'working',
      'awaiting-permission',
    ]);
    // For good: the first one is old, and the second one is read every second.
    made.opened = [];
    expect(await w.after(HOUR)).toEqual(['stale', 'awaiting-permission']);
    expect(made.opened).toHaveLength(3600);
    expect(w.sources.states()).toMatchObject([{ state: 'ok' }]);

    delete made.hangs['12.json'];
    letGo();
    expect(await w.after(2 * SECOND)).toEqual([
      'working',
      'awaiting-permission',
    ]);
  });

  it('can be a log: its session is as its file says, and the others have theirs', async () => {
    const made = new MadeUp();
    const startedAt = made.clock.wall() - 9;
    made.session(12, { startedAt, sessionId: 'chat-one' });
    made.session(13, { startedAt, sessionId: 'chat-two' });
    const w = made.watched();
    await w.after(SECOND);
    const at = made.clock.wall() + 100;
    made.hangs['chat-one'] = new Promise(() => {});
    for (const [pid, sessionId] of [
      [12, 'chat-one'],
      [13, 'chat-two'],
    ] as const) {
      made.logs[sessionId] = `${JSON.stringify({
        type: 'assistant',
        timestamp: new Date(at).toISOString(),
        message: { stop_reason: 'end_turn' },
      })}\n`;
      const chat = { startedAt, sessionId, statusUpdatedAt: at };
      made.session(pid, { ...chat, status: 'idle' });
    }
    expect(await w.after(5 * SECOND)).toEqual(['idle', 'done']);
    expect(await w.after(HOUR)).toEqual(['idle', 'done']);
    expect(made.logsNotRead).toEqual([[12, 'not-opened']]);
  });

  it('is one of two at the most, in all profiles together', async () => {
    const usual = new MadeUp();
    const work = new MadeUp();
    work.clock = usual.clock;
    const asked: string[] = [];
    for (const [name, made] of Object.entries({ usual, work })) {
      for (const pid of range(20)) made.session(pid);
      made.look = async (file) => {
        asked.push(`${name} ${file}`);
        return new Promise(() => {});
      };
    }
    const patience = new Patience(usual.clock);
    const sources = new Sources({
      hubId: HUB,
      sources: [
        usual.source(undefined, { patience }),
        work.source(undefined, { patience, name: 'claude-2', profile: 'b' }),
      ],
      clock: usual.clock,
      onFault: () => {},
    });
    sources.start();
    await usual.clock.pass(60 * SECOND);
    expect(asked).toEqual(['usual 1.json', 'work 1.json']);
    expect(sources.states().map(({ state }) => state)).toEqual(['ok', 'ok']);
  });
});

describe('a read that is given up', () => {
  it('opens no further file, and the next one begins', async () => {
    const made = new MadeUp();
    for (const pid of range(9, 12)) {
      made.session(pid);
      // Each one in time, and all together too late.
      made.folder![`${pid}.json`] = () =>
        new Promise((resolve) =>
          made.clock.after(900, () => resolve(JSON.stringify(says())))
        );
    }
    const w = made.watched();
    expect(await w.after(4999)).toEqual([]);
    expect(w.faults).toEqual([]);
    expect(await w.after(1)).toEqual([]);
    expect(w.faults).toMatchObject([{ reason: 'late' }]);
    await w.after(900);
    expect(made.opened).toHaveLength(6);
    for (const pid of range(9, 12)) made.session(pid);
    expect(await w.after(SECOND)).toHaveLength(9);
  });

  it('does not try half a file again', async () => {
    const made = new MadeUp();
    made.session(12);
    made.folder!['12.json'] = '{';
    const abort = new AbortController();
    const read = made.source().read(abort.signal, []);
    const isOver = expect(read).rejects.toThrow();
    await made.clock.pass(20);
    abort.abort();
    await made.clock.pass(100);
    await isOver;
    expect(made.opened).toEqual(['12.json']);
  });

  it('asks for no start time any more', async () => {
    const made = new MadeUp();
    made.session(12);
    const abort = new AbortController();
    made.folder!['12.json'] = () => {
      abort.abort();
      return JSON.stringify(says());
    };
    await expect(made.source().read(abort.signal, [])).rejects.toThrow();
    expect(made.questions).toEqual([]);
  });

  it('opens nothing when it was given up before', async () => {
    const made = new MadeUp();
    made.session(12);
    await expect(made.source().read(AbortSignal.abort(), [])).rejects.toThrow();
    expect(made.opened).toEqual([]);
  });
});

describe('the files of the first look', () => {
  /** 20 files of killed sessions, whose PIDs other programs have. */
  const stale = () => {
    const made = new MadeUp();
    made.isStartingNow = true;
    for (const pid of range(20)) {
      made.session(pid);
      made.running[pid] = LATER;
    }
    return made;
  };

  it('are never shown when the start times come after 3 s', async () => {
    const made = stale();
    made.session(21);
    const w = made.watched();
    for (let read = 0; read < 3; read++) {
      expect(await w.after(0)).toEqual([]);
      await w.after(SECOND);
    }
    // They were asked about, or nobody would ever know.
    expect(made.questions[0]).toHaveLength(21);
    made.isStartingNow = false;
    expect(await w.after(SECOND)).toEqual(['working']);
    expect(await w.after(20 * SECOND)).toEqual(['working']);
  });

  it('are shown after 10 s, as probable', async () => {
    const made = new MadeUp();
    made.isStartingNow = true;
    made.session(12, { status: 'waiting', waitingFor: 'permission prompt' });
    const w = made.watched();
    expect(await w.after(9999)).toEqual([]);
    expect(await w.after(1)).toEqual(['awaiting-permission?']);
    made.isStartingNow = false;
    expect(await w.after(SECOND)).toEqual(['awaiting-permission']);
  });

  it('that cannot be read wait too', async () => {
    const made = new MadeUp();
    made.isStartingNow = true;
    made.session(12);
    made.folder!['12.json'] = '';
    const w = made.watched();
    expect(await w.after(5 * SECOND)).toEqual([]);
    made.isStartingNow = false;
    expect(await w.after(SECOND + 100)).toEqual(['unknown']);
  });

  it('wait for nobody when nobody is starting', async () => {
    const made = new MadeUp();
    made.running[12] = null;
    made.session(12);
    made.started = async () => new Map();
    expect(await made.watched().after(0)).toEqual(['working?']);
  });

  it('do not hold back one that comes later', async () => {
    const made = stale();
    const w = made.watched();
    await w.after(0);
    made.session(40);
    expect(await w.after(SECOND)).toEqual(['working?']);
    made.isStartingNow = false;
    expect(await w.after(SECOND)).toEqual(['working']);
  });

  it('are the old ones only: a new file with the same PID is given at once', async () => {
    const made = stale();
    const w = made.watched();
    await w.after(0);
    made.remove(1);
    await w.after(SECOND);
    made.session(1, { sessionId: 'new' });
    expect(await w.after(SECOND)).toEqual(['working?']);
  });

  it('wait also when their process comes only after the first look', async () => {
    const made = new MadeUp();
    made.isStartingNow = true;
    made.folder = { '12.json': says() };
    const w = made.watched();
    await w.after(0);
    made.running[12] = LATER;
    expect(await w.after(SECOND)).toEqual([]);
    made.isStartingNow = false;
    expect(await w.after(SECOND)).toEqual([]);
  });

  it('are those of the first list that could be read', async () => {
    const made = stale();
    const { names } = made;
    made.names = () => Promise.reject(new Error());
    const w = made.watched();
    await w.after(0);
    made.names = names;
    expect(await w.after(SECOND)).toEqual([]);
  });
});
