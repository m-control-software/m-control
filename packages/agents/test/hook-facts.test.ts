import { AgentSession } from '@m-control/contracts';
import { describe, expect, it } from 'vitest';
import type { Reading } from '../src/facts';
import { HOOK_LIMIT_MS, type HookSays } from '../src/hook-facts';
import {
  at,
  EIGHT,
  found,
  notRead,
  only,
  reading,
  request,
  START,
  Watched,
} from './readings';

// What a hook event may do to a session that the files show: the delta of agent-sessions in B-202.

/** The agent asks, and that alone makes the session wait. */
const asks = (kind: 'permission' | 'input' = 'permission'): HookSays => ({
  is: 'asks',
  for: kind,
  adds: true,
});
/** It says for what, and not that somebody is waited for. */
const names = (kind: 'permission' | 'input' = 'permission'): HookSays => ({
  ...(asks(kind) as HookSays & { is: 'asks' }),
  adds: false,
});

const busy: Partial<Reading> = { turn: 'running', since: at('08:00:00') };
const idle: Partial<Reading> = { turn: 'over', since: at('08:00:00') };
const opened = (kind: 'dialog' | 'unknown' | 'permission' | 'input') => ({
  turn: null,
  requests: [request({ key: kind, kind })],
});

/** One session, and its tile after everything that happens to it. */
class Story {
  readonly watched = new Watched();
  constructor(...steps: Partial<Reading>[]) {
    for (const step of steps) this.read(step);
  }
  read(step: Partial<Reading>) {
    this.watched.read(step);
    return this;
  }
  hook(says: HookSays, agentId = 'a') {
    this.watched.hear(says, agentId);
    return this;
  }
  wait(ms: number) {
    this.watched.wait(ms);
    return this;
  }
  get tile() {
    return only(this.watched.all());
  }
  /** `?`: probably. */
  get says() {
    const { status, verified } = this.tile;
    return verified ? status : `${status}?`;
  }
}

describe('a hook that names the kind of a wait', () => {
  it('makes a question of a dialog in an idle session', () => {
    const story = new Story(idle, opened('dialog'));
    expect(story.says).toBe('idle?');
    expect(story.hook(names('input')).says).toBe('awaiting-input');
    expect(story.tile.openRequests).toBe(1);
  });

  it.each([
    ['permission', 'awaiting-permission'],
    ['input', 'awaiting-input'],
  ] as const)('says %s for a wait of an unknown kind', (kind, status) => {
    const story = new Story(busy, opened('unknown'));
    expect(story.says).toBe('awaiting-input?');
    expect(story.hook(names(kind)).says).toBe(status);
  });

  it('is only as sure as the request of the files', () => {
    const story = new Story(busy, { ...opened('unknown'), verified: false });
    expect(story.hook(names()).says).toBe('awaiting-permission?');
  });

  it('keeps the name for as long as that request is open, whatever comes', () => {
    const story = new Story(busy, opened('dialog')).hook(names());
    for (let n = 0; n < 5; n++) story.read(opened('dialog'));
    expect(story.says).toBe('awaiting-permission');
    expect(story.read(busy).says).toBe('working');
    // The next one is another one.
    story.read({
      turn: null,
      requests: [request({ key: 'next', kind: 'unknown' })],
    });
    expect(story.says).toBe('awaiting-input?');
  });

  it('names a dialog that opened within two seconds of it, since the earlier of the two', () => {
    const near = (since: string) => ({
      turn: null,
      requests: [request({ kind: 'dialog', since: at(since) })],
    });
    // The event is from 08:00:02, and the read from 08:00:04.
    const early = new Story(busy).hook(names()).read(near('08:00:04'));
    expect(early.says).toBe('awaiting-permission');
    expect(early.tile.statusSince).toBe(at('08:00:02'));
    const late = new Story(busy).hook(names()).read(near('08:00:01'));
    expect(late.says).toBe('awaiting-permission');
    expect(late.tile.statusSince).toBe(at('08:00:01'));
    const other = new Story(busy).hook(names()).wait(1000);
    expect(other.read(near('08:00:05')).says).toBe('awaiting-input?');
  });

  it('names what is open now, also when the clock of the day was set back', () => {
    const menu = {
      turn: 'over' as const,
      requests: [request({ kind: 'dialog', since: at('08:00:02') })],
    };
    const story = new Story(idle, menu).hook(names());
    story.watched.wall -= 60_000;
    expect(story.hook(names()).read(menu).says).toBe('awaiting-permission');
    // One that came before it was read has only its time.
    const { watched } = new Story(idle, menu);
    const early = { wall: EIGHT - 60_000, elapsed: 5001 };
    watched.sessions.hear('a', names(), early);
    expect(only(watched.all()).status).toBe('idle');
  });

  it('is about the next dialog only when it comes again, and not since the first one', () => {
    const dialog = (key: string, since: string) => ({
      turn: null,
      requests: [request({ key, kind: 'dialog', since: at(since) })],
    });
    const story = new Story(busy, dialog('one', '08:00:03')).hook(asks());
    // No read has seen that the first one was closed.
    story.wait(60_000).read(dialog('two', '08:01:05'));
    expect(story.says).toBe('awaiting-input?');
    expect(story.hook(asks()).says).toBe('awaiting-permission');
    expect(story.tile.statusSince).toBe(at('08:01:05'));
  });

  it('leaves a request next to it as it is, also one whose time nobody knows', () => {
    const { watched } = new Story();
    watched.read({
      turn: 'running',
      requests: [
        request({ key: 'known', kind: 'input' }),
        request({ key: 'not', kind: 'unknown', since: at('08:00:01') }),
      ],
    });
    watched.hear(names(), 'a');
    expect(only(watched.all())).toMatchObject({
      status: 'awaiting-permission',
      openRequests: 2,
      statusSince: at('08:00:01'),
    });
  });

  it('never changes a kind that the files know', () => {
    const story = new Story(busy, opened('input')).hook(asks('permission'));
    expect(story.says).toBe('awaiting-input');
    expect(story.tile).toMatchObject({
      openRequests: 1,
      statusSource: 'registry',
    });
  });

  it('takes the last word when two events name one request', () => {
    const story = new Story(busy, opened('unknown')).hook(names('input'));
    expect(story.wait(10).hook(names('permission')).says).toBe(
      'awaiting-permission'
    );
    expect(story.wait(10).hook(names('input')).says).toBe('awaiting-input');
  });

  it('makes no wait by itself', () => {
    const story = new Story(busy).hook(names());
    expect(story.says).toBe('working');
    expect(story.tile).toMatchObject({
      openRequests: 0,
      statusSource: 'registry',
    });
    expect(story.hook(names()).read(busy).says).toBe('working');
  });
});

describe('a hook that adds a wait', () => {
  it.each([
    ['permission', 'awaiting-permission?'],
    ['input', 'awaiting-input?'],
  ] as const)('of the kind %s, and only probably', (kind, says) => {
    const story = new Story(busy).wait(500).hook(asks(kind));
    expect(story.says).toBe(says);
    expect(story.tile).toMatchObject({
      statusSource: 'hooks',
      statusSince: '2026-12-31T08:00:02.500Z',
      openRequests: 1,
    });
    // A tile of the contract all the same.
    const { openRequests, pid, ...tile } = story.tile;
    expect([openRequests, pid]).toEqual([1, 12]);
    expect(() =>
      AgentSession.parse({ ...tile, sensitivity: 'full' })
    ).not.toThrow();
  });

  it('whatever the files say of the turn', () => {
    const states: Partial<Reading>[] = [
      busy,
      idle,
      { turn: 'failed' },
      { turn: 'starting' },
      { turn: null },
      { turn: 'running', requests: null },
      { turn: null, requests: null },
    ];
    for (const state of states)
      expect(new Story(state).hook(asks()).says).toBe('awaiting-permission?');
  });

  it('is there until the files say something new', () => {
    const story = new Story(busy).hook(asks());
    for (let n = 0; n < 5; n++) story.read(busy);
    expect(story.says).toBe('awaiting-permission?');
    // The names of a session are no news of its work.
    expect(story.read({ ...busy, title: 'Another' }).says).toBe(
      'awaiting-permission?'
    );
    expect(story.read({ ...busy, since: at('08:00:20') }).says).toBe('working');
    expect(story.tile.statusSource).toBe('registry');
    // And does not come back.
    expect(story.read(busy).says).toBe('working');
  });

  it('ends also when only the turn is another one, and with a request that has gone', () => {
    const untold = { turn: 'running' } as const;
    expect(new Story(untold).hook(asks()).read({ turn: 'over' }).says).toBe(
      'idle'
    );
    const story = new Story(untold).hook(asks()).read(opened('permission'));
    expect(story.says).toBe('awaiting-permission');
    expect(story.read(untold).says).toBe('working');
  });

  it('gives its place to the same wait of the files, without a gap', () => {
    const story = new Story(busy).hook(asks());
    story.read({
      turn: 'running',
      requests: [request({ since: at('08:00:03') })],
    });
    expect(story.tile).toMatchObject({
      status: 'awaiting-permission',
      verified: true,
      statusSource: 'registry',
      statusSince: at('08:00:03'),
    });
  });

  it('counts as one, however often it comes, since the first time', () => {
    const story = new Story(busy).hook(asks()).wait(700).hook(asks());
    expect(story.tile).toMatchObject({
      openRequests: 1,
      statusSince: at('08:00:02'),
    });
    // One that only names does not take it back.
    expect(story.hook(names()).says).toBe('awaiting-permission?');
  });

  it('does so after one that only named: then since that second one', () => {
    const story = new Story(busy).hook(names()).wait(1000).hook(asks());
    expect(story.tile.statusSince).toBe(at('08:00:03'));
  });

  it('holds one of each kind, and a permission stands before an answer', () => {
    const story = new Story(busy).hook(asks('input')).wait(500).hook(asks());
    expect(story.says).toBe('awaiting-permission?');
    expect(story.tile).toMatchObject({
      openRequests: 2,
      statusSince: at('08:00:02'),
    });
  });

  it('is over with a menu that the user has opened', () => {
    const menu = {
      turn: 'over' as const,
      requests: [request({ kind: 'dialog', since: at('08:01:00') })],
    };
    const story = new Story(idle).hook(asks()).read(menu);
    expect(story.says).toBe('idle?');
    expect(story.read(idle).says).toBe('idle');
  });

  it('gets old with its session', () => {
    const story = new Story(busy).hook(asks()).wait(10_001);
    expect(story.tile).toMatchObject({
      status: 'stale',
      lastStatus: 'awaiting-permission',
      verified: false,
    });
  });

  it('waits also for a session that could never be read', () => {
    const { watched } = new Story();
    watched.took(found([], { notRead: [notRead({ agentId: 'a' })] }));
    watched.hear(asks(), 'a');
    expect(only(watched.all())).toMatchObject({
      status: 'awaiting-permission',
      verified: false,
    });
    // What was so before the event is no news.
    expect(only(watched.read(busy)).status).toBe('awaiting-permission');
    expect(only(watched.read({ ...idle, since: at('08:00:09') })).status).toBe(
      'idle'
    );
  });

  it('is over with the request that the files showed when it came, whatever the times say', () => {
    // A notification about a prompt that is answered in the same moment: 08:00:04 is before its arrival.
    const story = new Story(busy, opened('permission')).wait(50).hook(asks());
    expect(story.read({ ...busy, since: at('08:00:04') }).says).toBe('working');
    const dialog = new Story(busy, opened('dialog')).wait(50).hook(asks());
    expect(dialog.read({ ...busy, since: at('08:00:04') }).says).toBe(
      'working'
    );
    // Also when it was not read at once, and came first.
    const first = new Story(busy).hook(asks()).read(opened('permission'));
    expect(first.read(busy).says).toBe('working');
  });

  it('is not over with what was true before it, and was read only now', () => {
    // A turn can begin and ask between two reads.
    const turn = { ...busy, since: at('08:00:01') };
    expect(new Story(idle).hook(asks()).read(turn).says).toBe(
      'awaiting-permission?'
    );
    const blind = { ...turn, requests: null, since: at('08:00:02') };
    expect(new Story(idle).hook(asks()).read(blind).says).toBe(
      'awaiting-permission?'
    );
    const later = { ...busy, since: '2026-12-31T08:00:02.001Z' };
    expect(new Story(idle).hook(asks()).read(later).says).toBe('working');
  });

  it('is over with the files also when the clock of the day was set back', () => {
    // An hour back right after the event, so that every later time of a file is from before it.
    const story = new Story(busy).hook(asks());
    story.watched.wall -= 3_600_000;
    expect(story.read(busy).says).toBe('awaiting-permission?');
    expect(story.read({ ...busy, since: at('07:00:09') }).says).toBe('working');
  });

  it('is over with the second thing that the files say, whatever time they have', () => {
    // The first read can have what was so before the event. What is new in the next one is later for sure.
    const story = new Story(idle).hook(asks());
    story.read({ ...busy, since: at('08:00:01') });
    expect(story.says).toBe('awaiting-permission?');
    expect(story.read({ ...idle, since: at('08:00:01') }).says).toBe('idle');
  });

  it('is not over with a read that had begun before it, until the next one', () => {
    const { watched } = new Story(idle);
    const began = watched.wait(1000).now;
    watched.wait(500).hear(asks(), 'a');
    const take = (moment: typeof began, step: Partial<Reading>) => {
      watched.sessions.take(found([reading(step)]), moment);
      return only(watched.all()).status;
    };
    const turn = { ...busy, since: at('08:00:02') };
    expect(take(began, turn)).toBe('awaiting-permission');
    // The first read that began after it. What is new there can still be from before it: 08:00:03.5.
    const before = { ...busy, since: at('08:00:03') };
    expect(take(watched.wait(500).now, before)).toBe('awaiting-permission');
    const next = { ...idle, since: at('08:00:03') };
    expect(take(watched.wait(1000).now, next)).toBe('idle');
  });

  it('is over when the time of a session is not known any more, and it does something else', () => {
    const story = new Story(busy).hook(asks()).read({ ...busy, since: null });
    expect(story.says).toBe('working');
    const other = new Story(idle).hook(asks()).read(busy).read(busy);
    expect(other.says).toBe('awaiting-permission?');
    expect(other.read({ turn: 'over', since: null }).says).toBe('idle');
  });

  it('is not over with the first reading of such a session when that has no time', () => {
    const { watched } = new Story();
    watched.took(found([], { notRead: [notRead({ agentId: 'a' })] }));
    watched.hear(asks(), 'a');
    const [tile] = watched.read({ turn: 'running' });
    expect(tile.status).toBe('awaiting-permission');
  });

  it('is over when the first reading of such a session is from after it, or of another chat', () => {
    for (const next of [
      { ...busy, since: at('08:00:03') },
      { ...busy, agentId: 'b' },
    ]) {
      const { watched } = new Story();
      watched.took(
        found([], { notRead: [notRead({ agentId: 'a', startTime: START })] })
      );
      watched.hear(asks(), 'a');
      expect(only(watched.read(next)).status).toBe('working');
    }
  });

  it('is no news when the files have moved on since it arrived', () => {
    const { watched } = new Story(busy);
    watched.read({ ...busy, since: at('08:00:03') });
    const late = { wall: EIGHT + 2500, elapsed: 7500 };
    const other = { wall: EIGHT + 2500, elapsed: watched.elapsed + 1 };
    expect(watched.sessions.hear('a', asks(), late)).toBe(true);
    expect(only(watched.all()).status).toBe('working');
    // One that comes only now is news, also when the clock of the day was set back.
    expect(watched.sessions.hear('a', asks(), other)).toBe(true);
    expect(only(watched.all()).status).toBe('awaiting-permission');
    expect(only(watched.read({ ...busy, since: at('08:00:03') })).status).toBe(
      'awaiting-permission'
    );
  });
});

describe('a hook never takes a wait away', () => {
  it.each([
    ['permission', 'awaiting-permission', 'awaiting-permission'],
    ['input', 'awaiting-input', 'awaiting-input'],
    ['unknown', 'awaiting-permission', 'awaiting-input'],
  ] as const)(
    'that the files show as %s, whatever it asks for',
    (kind, permission, input) => {
      for (const [say, status] of [
        [asks('permission'), permission],
        [names('permission'), permission],
        [asks('input'), input],
        [names('input'), input],
      ] as const)
        expect(new Story(busy, opened(kind)).hook(say).says).toBe(status);
    }
  );
});

describe('an event that comes after its request was closed', () => {
  const answered: Partial<Reading> = { turn: 'running', since: at('08:01:00') };
  const over: Partial<Reading> = { turn: 'over', since: at('08:01:00') };

  it.each([
    ['in a turn that runs on', answered, 'working'],
    ['when the turn is over', over, 'idle'],
  ] as const)('makes no wait, %s', (_when, next, says) => {
    for (const kind of ['permission', 'input', 'unknown'] as const) {
      const story = new Story(busy, opened(kind)).read(next).wait(5000);
      expect(story.hook(asks()).says).toBe(says);
      for (let n = 0; n < 5; n++) story.read(next);
      expect(story.says).toBe(says);
    }
  });

  it('counts again as soon as an agent would have ended the hook of that request', () => {
    const story = new Story(busy, opened('permission'), answered);
    expect(story.wait(HOOK_LIMIT_MS + 1).hook(asks()).says).toBe(
      'awaiting-permission?'
    );
    // The time limit that is written into the settings of an agent, in seconds: see HOOK_LIMIT_MS.
    expect(HOOK_LIMIT_MS).toBe(5 * 1000);
  });

  it('has the clock that nobody can set, and can still name what is open next', () => {
    const story = new Story(busy, opened('permission'), answered);
    story.watched.wall += 3_600_000;
    expect(story.hook(asks()).read(answered).says).toBe('working');
    expect(story.read(opened('dialog')).hook(asks()).says).toBe(
      'awaiting-permission'
    );
  });

  it('leaves no gap when the second of two requests is shown 109 ms later', () => {
    const first = {
      turn: 'running',
      requests: [request({ key: 'one', since: at('08:00:03') })],
    } as const;
    const second = {
      turn: 'running',
      requests: [request({ key: 'two', since: at('08:01:00') })],
    } as const;
    // No read falls between the two, and the event of the first one comes when the second is open.
    const story = new Story(busy, first, second).hook(asks());
    expect(story.says).toBe('awaiting-permission');
    expect(story.read(second).says).toBe('awaiting-permission');
    expect(story.read(answered).says).toBe('working');
    // And when a read does: the event makes no wait of its own, and the files have the second one in the next read.
    const gap = new Story(busy, first, answered).hook(asks());
    expect(gap.says).toBe('working');
    expect(gap.wait(-1891).read(second).says).toBe('awaiting-permission');
    expect(gap.tile.verified).toBe(true);
  });

  it('is another one 6 s after a prompt that began right behind the first, also when the files miss that', () => {
    const story = new Story(busy, opened('permission'), answered);
    story.hook(names());
    for (let n = 0; n < 3; n++) story.read(answered);
    expect(story.hook(asks()).says).toBe('awaiting-permission?');
  });

  it('is about no menu of the user, but about one that a hook has named', () => {
    const closed = { ...idle, since: at('08:01:00') };
    const menu = new Story(idle, opened('dialog'), closed).hook(asks());
    expect(menu.says).toBe('awaiting-permission?');
    const named = new Story(idle, opened('dialog')).hook(names());
    expect(named.says).toBe('awaiting-permission');
    expect(named.read(closed).hook(asks()).says).toBe('idle');
  });

  it('takes no wait away that stands, and is of no matter to a new chat', () => {
    const story = new Story(busy, opened('permission'), answered);
    story.wait(6000).hook(asks()).hook(asks());
    expect(story.says).toBe('awaiting-permission?');
    const next = new Story(busy, opened('permission'));
    next.read({ ...answered, agentId: 'b' }).hook(asks(), 'b');
    expect(next.says).toBe('awaiting-permission?');
  });

  it('is not sure about a request that the files cannot show any more', () => {
    const blind = { ...answered, requests: null };
    const story = new Story(busy, opened('permission'), blind).hook(asks());
    expect(story.says).toBe('awaiting-permission?');
  });
});

describe('whose event it is', () => {
  it('is that of the session with its id, and of no other one', () => {
    const { watched } = new Story();
    watched.read(busy, { ...busy, pid: 13, agentId: 'b' });
    expect(watched.hear(asks(), 'b')).toBe(true);
    expect(watched.hear(asks(), 'c')).toBe(false);
    expect(watched.all().map(({ status }) => status)).toEqual([
      'working',
      'awaiting-permission',
    ]);
  });

  it('is that of both when two processes have one chat', () => {
    const { watched } = new Story();
    watched.read(busy, { ...busy, pid: 13 });
    watched.hear(asks(), 'a');
    for (const { status } of watched.all())
      expect(status).toBe('awaiting-permission');
  });

  it("is nobody's after a new chat in the same terminal, and that one does not wait", () => {
    const story = new Story(busy).hook(asks());
    story.read({ ...busy, agentId: 'b' });
    expect(story.says).toBe('working');
    expect(story.watched.hear(asks(), 'a')).toBe(false);
    expect(story.says).toBe('working');
    expect(story.hook(asks(), 'b').says).toBe('awaiting-permission?');
  });

  it('is no news for one whose reading does not say the id this time', () => {
    const story = new Story(busy).hook(asks()).read({ ...busy, agentId: null });
    expect(story.says).toBe('awaiting-permission?');
  });

  it('changes nothing of a session that has ended', () => {
    const story = new Story(busy).hook(asks()).read({ process: 'gone' });
    expect(story.tile).toMatchObject({
      status: 'ended',
      statusSource: 'registry',
      openRequests: 0,
    });
    expect(story.watched.hear(asks(), 'a')).toBe(false);
    expect(story.says).toBe('ended');
  });

  it('ends with a session that is only missing and whose process is gone', () => {
    const story = new Story(busy).hook(asks());
    const { id } = story.tile;
    story.watched.took(found([], { missing: [{ id, process: 'gone' }] }));
    expect(story.tile).toMatchObject({
      status: 'ended',
      statusSource: 'registry',
    });
  });

  it('makes no session', () => {
    const { watched } = new Story();
    watched.took(found([reading(busy)].slice(1)));
    expect(watched.hear(asks(), 'a')).toBe(false);
    expect(watched.all()).toEqual([]);
  });
});
