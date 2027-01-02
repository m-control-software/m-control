import { describe, expect, it } from 'vitest';
import type {
  ConversationAnswer,
  ConversationAsked,
} from '../src/conversation';
import {
  type ConversationFault,
  type Fault,
  type Source,
  Sources,
} from '../src/index';
import { FakeClock } from './fake-clock';
import { says } from './log-lines';
import { MadeUp } from './made-up-files';
import { AGENT_ID, MadeUpLogs } from './made-up-logs';
import { found, HUB, reading } from './readings';
import { MARK } from './recording';

/** From the id of a session to its conversation: who is asked, and who waits for whom. */

const HERE = { before: null, after: null };
const good: ConversationAnswer = {
  part: {
    readable: 'yes',
    reset: true,
    entries: [{ kind: 'note', id: '0.0', at: null, is: 'interrupted' }],
    more: false,
    older: null,
    newer: '00000000.9',
  },
  because: null,
};
const notNow = {
  readable: 'not-now',
  reset: false,
  entries: [],
  more: false,
  older: null,
  newer: null,
};

/** A hub whose one source answers when the test says so. */
function hub(change: Partial<Source> = {}) {
  const clock = new FakeClock();
  const faults: Fault[] = [];
  const told: ConversationFault[] = [];
  const asked: ConversationAsked[] = [];
  const signals: AbortSignal[] = [];
  const answers: ((answer: ConversationAnswer) => void)[] = [];
  const given = { sessions: [reading()], isGone: false, reads: 0 };
  const source: Source = {
    name: 'claude-2',
    agent: 'claude',
    profile: 'home',
    label: 'a client',
    kind: 'registry',
    perProcess: 'one',
    everyMs: 1000,
    limitMs: 5000,
    freshMs: 10_000,
    read: async (_signal, held) => {
      given.reads += 1;
      const missing = held.map(({ id }) => ({ id, process: 'gone' as const }));
      return given.isGone ? found([], { missing }) : found(given.sessions);
    },
    conversation: (what, signal) => {
      asked.push(what);
      signals.push(signal);
      return new Promise((resolve) => answers.push(resolve));
    },
    ...change,
  };
  const all = new Sources({
    hubId: HUB,
    sources: [source],
    clock,
    onFault: (fault) => faults.push(fault),
    onConversationNotRead: (fault) => told.push(fault),
  });
  const ids = () => all.sessions().map(({ id }) => id);
  /** Requests, whose answers are there when they are there. */
  const ask = (count = 1, id = ids()[0]) =>
    Array.from({ length: count }, () => {
      const request = { is: null as string | null };
      void all.conversationOf(id, HERE).then(({ readable }) => {
        request.is = readable;
      });
      return request;
    });
  return { all, clock, faults, told, asked, signals, answers, given, ids, ask };
}
const started = async (change: Partial<Source> = {}) => {
  const h = hub(change);
  h.all.start();
  await h.clock.pass(0);
  return h;
};
const words = (requests: { is: string | null }[]) =>
  requests.map(({ is }) => is);

describe('the source of a session', () => {
  it('is asked with what it knows the session by, and its answer is passed on', async () => {
    const since = '2026-12-31T07:00:00.000Z';
    const h = await started();
    h.given.sessions = [reading({ agentId: 'chat-1', since })];
    await h.clock.pass(1000);
    const [id] = h.ids();
    const place = { before: '00000000.5', after: null };
    const asking = h.all.conversationOf(id, place);
    await h.clock.pass(0);
    h.answers[0](good);
    expect(await asking).toEqual(good.part);
    expect(h.asked).toEqual([
      { hubId: HUB, id, agentId: 'chat-1', since, ...place },
    ]);
    expect(h.told).toEqual([]);
  });

  it('is not asked for an id that nobody has, and not without a conversation', async () => {
    const none = {
      ...notNow,
      readable: 'no-conversation',
      reset: true,
    };
    const h = await started();
    expect(await h.all.conversationOf(HUB, HERE)).toEqual(none);
    expect(h.asked).toEqual([]);
    const other = await started({ conversation: undefined });
    expect(await other.all.conversationOf(other.ids()[0], HERE)).toEqual(none);
    expect(other.told).toEqual([]);
  });

  it('is asked for a session that has ended, until that is dismissed', async () => {
    const h = await started({ conversation: async () => good });
    const [id] = h.ids();
    h.given.isGone = true;
    await h.clock.pass(60_000);
    expect(h.all.sessions()).toMatchObject([{ id, status: 'ended' }]);
    expect(await h.all.conversationOf(id, HERE)).toEqual(good.part);
    h.all.dismiss(id);
    expect(await h.all.conversationOf(id, HERE)).toMatchObject({
      readable: 'no-conversation',
    });
  });

  it('is asked only when it is its turn, for what the session is then', async () => {
    const h = await started();
    await h.clock.pass(999);
    const [first, second, third] = h.ask(3);
    await h.clock.pass(0);
    h.given.sessions = [reading({ agentId: 'after /clear' })];
    await h.clock.pass(1);
    h.answers[0](good);
    await h.clock.pass(0);
    expect(h.asked.map(({ agentId }) => agentId)).toEqual([
      'a',
      'after /clear',
    ]);
    h.given.isGone = true;
    await h.clock.pass(1000);
    h.all.dismiss(h.ids()[0]);
    h.answers[1](good);
    await h.clock.pass(0);
    expect(words([first, second, third])).toEqual([
      'yes',
      'yes',
      // It went while this one waited.
      'no-conversation',
    ]);
    expect(h.asked).toHaveLength(2);
  });
});

describe('a conversation that could not be read', () => {
  it('is one word for the hub, once for each session and word', async () => {
    let because: ConversationAnswer['because'] = 'not-opened';
    const part = { ...good.part, readable: 'not-now' as const, entries: [] };
    const h = await started({ conversation: async () => ({ part, because }) });
    h.given.sessions = [reading(), reading({ pid: 13 })];
    await h.clock.pass(1000);
    const [one, two] = h.ids();
    for (let i = 0; i < 1000; i++)
      expect(await h.all.conversationOf(one, HERE)).toEqual(part);
    await h.all.conversationOf(two, HERE);
    because = 'no-file';
    await h.all.conversationOf(one, HERE);
    const source = 'claude-2';
    expect(h.told).toEqual([
      { source, is: 'not-opened', pid: 12, error: null },
      { source, is: 'not-opened', pid: 13, error: null },
      { source, is: 'no-file', pid: 12, error: null },
    ]);
  });

  it('has the error of a source that throws, and only for the hub', async () => {
    const error = new Error(`${MARK} in /home/${MARK}`);
    for (const conversation of [
      () => Promise.reject(error),
      () => {
        throw error;
      },
    ]) {
      const h = await started({ conversation });
      const answer = await h.all.conversationOf(h.ids()[0], HERE);
      expect(answer).toEqual(notNow);
      await h.all.conversationOf(h.ids()[0], HERE);
      expect(h.told).toEqual([
        { source: 'claude-2', is: 'threw', pid: 12, error },
      ]);
      // The reading of the sessions has nothing to do with it.
      expect(h.faults).toEqual([]);
      expect(h.all.states()).toMatchObject([{ state: 'ok' }]);
    }
  });

  it('has its answer also when the log of the hub does not work', async () => {
    const h = await started({
      conversation: () => Promise.reject(new Error('x')),
    });
    const broken = new Sources({
      hubId: HUB,
      sources: [
        {
          name: 'claude',
          agent: 'claude',
          profile: 'home',
          label: null,
          kind: 'registry',
          perProcess: 'one',
          everyMs: 1000,
          limitMs: 5000,
          freshMs: 10_000,
          read: async () => found([reading()]),
          conversation: () => Promise.reject(new Error('x')),
        },
      ],
      clock: h.clock,
      onFault: () => undefined,
      onConversationNotRead: () => {
        throw new Error('the disk is full');
      },
    });
    broken.start();
    await h.clock.pass(0);
    const [{ id }] = broken.sessions();
    expect(await broken.conversationOf(id, HERE)).toEqual(notNow);
  });

  it('is told again of a session that came after the one that is gone', async () => {
    const h = await started({
      conversation: () => Promise.reject(new Error('x')),
    });
    const [first] = h.ids();
    await h.all.conversationOf(first, HERE);
    h.given.isGone = true;
    await h.clock.pass(1000);
    h.all.dismiss(first);
    h.given.isGone = false;
    h.given.sessions = [reading({ pid: 14 })];
    await h.clock.pass(1000);
    await h.all.conversationOf(h.ids()[0], HERE);
    expect(h.told.map(({ pid }) => pid)).toEqual([12, 14]);
    const { toldOf } = h.all as unknown as { toldOf: Map<string, unknown> };
    expect([...toldOf.keys()]).toEqual(h.ids());
  });
});

// By what it means and not by a clock: whatever happens to a view, the sessions are read and told.
describe('the tiles stay quick', () => {
  it('while the read of a conversation never returns', async () => {
    const h = await started();
    const [request] = h.ask();
    await h.clock.pass(0);
    h.given.sessions = [reading({ turn: 'running' })];
    await h.clock.pass(1000);
    expect(h.all.sessions()).toMatchObject([{ status: 'working' }]);
    expect(request.is).toBeNull();
    const before = h.given.reads;
    h.given.sessions = [reading({ turn: 'over', finished: true })];
    await h.clock.pass(10_000);
    expect(h.given.reads).toBe(before + 10);
    expect(h.all.sessions()).toMatchObject([{ status: 'done' }]);
    expect(h.all.states()).toMatchObject([{ state: 'ok' }]);
    expect(h.faults).toEqual([]);
  });

  it('and the request has its answer at its limit, and the next ones at once', async () => {
    const h = await started();
    const first = h.ask();
    await h.clock.pass(1999);
    expect(words(first)).toEqual([null]);
    expect(h.signals[0].aborted).toBe(false);
    await h.clock.pass(1);
    expect(words(first)).toEqual(['not-now']);
    expect(h.signals[0].aborted).toBe(true);
    const next = h.ask(3);
    await h.clock.pass(0);
    expect(words(next)).toEqual(['not-now', 'not-now', 'not-now']);
    expect(h.told.map(({ is }) => is)).toEqual(['late', 'busy']);
    // No other one is opened, until it returns.
    await h.clock.pass(60_000);
    expect(h.asked).toHaveLength(1);
    h.answers[0](good);
    await h.clock.pass(0);
    const last = h.ask();
    await h.clock.pass(0);
    h.answers[1](good);
    await h.clock.pass(0);
    expect(words([...first, ...last])).toEqual(['not-now', 'yes']);
  });

  it('with one read open at a time, and four that wait', async () => {
    const h = await started();
    const requests = h.ask(6);
    await h.clock.pass(0);
    expect(words(requests)).toEqual([null, null, null, null, null, 'not-now']);
    for (let i = 0; i < 5; i++) {
      expect(h.asked).toHaveLength(i + 1);
      h.answers[i](good);
      await h.clock.pass(0);
    }
    expect(words(requests)).toEqual([...Array(5).fill('yes'), 'not-now']);
    expect(h.told.map(({ is }) => is)).toEqual(['busy']);
    expect(h.clock.waiting).toBe(1);
  });

  it('and whoever waits for one that hangs has an answer with it', async () => {
    const h = await started();
    const first = h.ask(2);
    await h.clock.pass(1500);
    const second = h.ask();
    await h.clock.pass(500);
    expect(words([...first, ...second])).toEqual(Array(3).fill('not-now'));
    expect(h.asked).toHaveLength(1);
  });

  it('and the time in the line counts', async () => {
    const h = await started();
    const first = h.ask();
    await h.clock.pass(1000);
    const second = h.ask();
    await h.clock.pass(500);
    h.answers[0](good);
    await h.clock.pass(1499);
    expect(words([...first, ...second])).toEqual(['yes', null]);
    await h.clock.pass(1);
    expect(words(second)).toEqual(['not-now']);
    // One that is late is the one that hangs, also when it began late.
    expect(h.told.map(({ is }) => is)).toEqual(['late']);
  });

  it('and a stop answers everybody, and begins nothing more', async () => {
    const h = await started();
    const requests = h.ask(3);
    await h.clock.pass(0);
    h.all.stop();
    await h.clock.pass(0);
    expect(words(requests)).toEqual(Array(3).fill('not-now'));
    expect(h.signals[0].aborted).toBe(true);
    h.answers[0](good);
    const later = h.ask();
    await h.clock.pass(0);
    expect(words(later)).toEqual(['not-now']);
    expect(h.asked).toHaveLength(1);
    expect(h.clock.waiting).toBe(0);
  });

  it('and a hundred requests change no status and no time of it', async () => {
    const tell = async (requests: number) => {
      const h = await started({ conversation: async () => good });
      const told: unknown[] = [];
      for (const turn of ['running', 'running', 'over'] as const) {
        h.given.sessions = [
          reading({ turn, finished: turn === 'over' || null }),
        ];
        for (let i = 0; i < 10; i++) {
          const asked = h.ask(requests / 20);
          await h.clock.pass(300);
          expect(words(asked)).toEqual(asked.map(() => 'yes'));
          told.push(h.all.sessions());
        }
      }
      return told;
    };
    expect(await tell(100)).toEqual(await tell(0));
  });
});

describe('the source of Claude Code', () => {
  /** Two profiles of one hub, each with its own folder of logs. */
  const claude = () => {
    const files = new MadeUp();
    const logs = [new MadeUpLogs(), new MadeUpLogs()];
    const all = new Sources({
      hubId: HUB,
      sources: logs.map((its, i) =>
        files.source('linux', {
          name: `claude-${i}`,
          profile: `p${i}`,
          conversations: { files: its, giveBack: async () => undefined },
        })
      ),
      clock: files.clock,
      onFault: () => undefined,
    });
    files.session(12, { sessionId: AGENT_ID, status: 'busy' });
    return { files, logs, all };
  };

  it('reads the log of a session that works ever since, in the folder of its profile', async () => {
    const { files, logs, all } = claude();
    logs[0].put(`${says('here')}\n`);
    logs[1].put(`${says('there')}\n`);
    all.start();
    await files.clock.pass(60_000);
    const sessions = all.sessions();
    expect(sessions).toMatchObject([
      { status: 'working' },
      { status: 'working' },
    ]);
    const said = await Promise.all(
      sessions.map(
        async ({ id }) => (await all.conversationOf(id, HERE)).entries
      )
    );
    expect(said).toMatchObject([[{ text: 'here' }], [{ text: 'there' }]]);
    // The status has not asked for it.
    expect(files.logsRead).toEqual([]);
  });

  // Node has four threads for files. Two can hang for the tiles, and one for a conversation.
  it('has a place of its own next to the two files that may hang', async () => {
    const made = new MadeUp();
    const log = new MadeUpLogs(`${says('here')}\n`);
    const conversations = { files: log, giveBack: async () => undefined };
    const all = new Sources({
      hubId: HUB,
      sources: [made.source('linux', { conversations })],
      clock: made.clock,
      onFault: () => undefined,
    });
    made.session(12, { sessionId: AGENT_ID });
    for (const pid of [13, 14, 15]) made.session(pid, { sessionId: `${pid}` });
    all.start();
    await made.clock.pass(1000);
    const [{ id }] = all.sessions();
    const never = new Promise<void>(() => undefined);
    const statuses = () => all.sessions().map(({ status }) => status);
    const ask = async () => {
      const answer = all.conversationOf(id, HERE);
      await made.clock.pass(2000);
      return (await answer).readable;
    };

    // Two hang for the tiles: no other session file is opened, and the conversation is there.
    const letGo: (() => void)[] = [];
    for (const name of ['14.json', '15.json'])
      made.hangs[name] = new Promise((resolve) => letGo.push(resolve));
    await made.clock.pass(20_000);
    expect(statuses()).toEqual(Array(4).fill('stale'));
    expect(await ask()).toBe('yes');
    made.hangs = {};
    for (const go of letGo) go();
    await made.clock.pass(2000);
    expect(statuses()).toEqual(Array(4).fill('working'));

    // The conversation hangs, and a file with it: that is one of the two, and the others go on.
    log.before = (what) => (what === 'read' ? never : undefined);
    expect(await ask()).toBe('not-now');
    made.hangs['14.json'] = never;
    const waits = { status: 'waiting', waitingFor: 'permission prompt' };
    made.session(15, { sessionId: '15', ...waits });
    await made.clock.pass(20_000);
    expect(statuses()).toEqual([
      'working',
      'working',
      'stale',
      'awaiting-permission',
    ]);
  });

  it('has no conversation where nobody reads one', async () => {
    const source = new MadeUp().source('linux', { conversations: null });
    expect(source.conversation).toBeUndefined();
  });
});
