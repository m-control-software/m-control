import { AgentSession } from '@m-control/contracts';
import { describe, expect, it } from 'vitest';
import type { Reading } from '../src/facts';
import {
  at,
  found,
  HUB,
  LATER,
  notRead,
  only,
  reading,
  request,
  START,
  Watched,
} from './readings';

const permission = { requests: [request()] };
const dialog = { requests: [request({ key: 'd', kind: 'dialog' })] };
const working: Partial<Reading> = { turn: 'running' };
const finished: Partial<Reading> = { turn: 'over', finished: true };

/** Reads one session several times, and gives what is shown after each. */
const story = (...steps: Partial<Reading>[]) => {
  const watched = new Watched();
  return steps.map((step) => only(watched.read(step)));
};
const statuses = (...steps: Partial<Reading>[]) =>
  story(...steps).map((s) => (s.verified ? s.status : `${s.status}?`));

describe('what a session tells', () => {
  it('is a session of the contract, with the number of its open requests and its PID', () => {
    const session = only(
      new Watched('one', HUB, 'work').read({
        title: 'Write the model',
        branch: 'main',
        since: at('07:55:00'),
      })
    );
    const { openRequests, pid, ...rest } = session;
    expect(AgentSession.parse({ ...rest, sensitivity: 'full' })).toEqual({
      ...rest,
      sensitivity: 'full',
    });
    expect(openRequests).toBe(0);
    expect(pid).toBe(12);
    expect(rest).toEqual({
      hubId: '3b1f0c1e-7d7b-4e53-9a55-1c0f5f1c9e21',
      id: expect.any(String),
      agent: 'claude',
      profile: 'work',
      surface: 'terminal',
      project: 'm-control',
      title: 'Write the model',
      branch: 'main',
      status: 'idle',
      statusSince: at('07:55:00'),
      statusSource: 'registry',
      verified: true,
      readAt: at('08:00:02'),
      lastStatus: null,
    });
  });

  it('has the names of the last reading, also when one is not known any more', () => {
    const [, second] = story(
      { title: 'One chat', branch: 'main' },
      { title: null, branch: 'next', project: null, surface: null }
    );
    expect(second).toMatchObject({
      title: null,
      branch: 'next',
      project: null,
      surface: null,
    });
  });
});

describe('the label of a profile', () => {
  const idWith = (label: string | null) => {
    const { id, profile } = only(new Watched('one', HUB, label).read({}));
    expect(profile).toBe(label);
    return id;
  };
  it('is told as it is, and changes no id', () => {
    expect(new Set([null, 'work', 'private'].map(idWith)).size).toBe(1);
  });

  it('is told of a session that could not be read too', () => {
    const watched = new Watched('one', HUB, 'work');
    watched.took(found([], { notRead: [notRead()] }));
    expect(only(watched.all()).profile).toBe('work');
  });
});

describe('since when', () => {
  it('is not known at the first look, when the source has no time', () => {
    expect(story(working)[0].statusSince).toBeNull();
  });

  it('is the read at which the status changed, and stays', () => {
    expect(story(working, {}, {}, working).map((s) => s.statusSince)).toEqual([
      null,
      at('08:00:04'),
      at('08:00:04'),
      at('08:00:08'),
    ]);
  });

  it('is what the source says', () => {
    expect(
      story(working, { since: at('08:00:03') }, {}).map((s) => s.statusSince)
    ).toEqual([null, at('08:00:03'), at('08:00:03')]);
  });

  it('is the oldest open request, and not the time of the reading', () => {
    const since = at('08:00:00');
    const ask = request({ key: 'q', kind: 'input', since: at('07:50:00') });
    const allow = request({ since: at('07:58:00') });
    expect(
      story(
        { since, requests: [allow, ask] },
        { since, requests: [allow] },
        { since, requests: [ask] }
      ).map((s) => [s.status, s.openRequests, s.statusSince])
    ).toEqual([
      ['awaiting-permission', 2, at('07:50:00')],
      ['awaiting-permission', 1, at('07:58:00')],
      ['awaiting-input', 1, at('07:50:00')],
    ]);
  });

  it('is the read that first saw a request without a time, and stays', () => {
    const second = request({ key: 'r2' });
    expect(
      story(
        working,
        permission,
        { requests: [request(), second] },
        { requests: [second, request()] },
        { requests: [second] }
      ).map((s) => s.statusSince)
    ).toEqual([null, ...Array(3).fill(at('08:00:04')), at('08:00:06')]);
  });

  it('takes the time of the reading for a new request that has none', () => {
    expect(
      story(working, { ...permission, since: at('08:00:03') })[1].statusSince
    ).toBe(at('08:00:03'));
  });

  it('is the first read that could see requests at all', () => {
    expect(
      story({ requests: null }, permission).map((s) => s.statusSince)
    ).toEqual([null, at('08:00:04')]);
  });

  it('is what the source says, when it cannot see requests', () => {
    const since = at('07:00:00');
    expect(story({ requests: null, since })[0].statusSince).toBe(since);
  });

  it('is not known for a request that was open at the first look', () => {
    const ask = request({ key: 'q', kind: 'input' });
    expect(
      story({ requests: [request(), ask] }, { requests: [ask] }).map((s) => [
        s.status,
        s.statusSince,
      ])
    ).toEqual([
      ['awaiting-permission', null],
      ['awaiting-input', null],
    ]);
  });

  it('is the last good reading, when that is old', () => {
    const watched = new Watched();
    watched.read({ since: at('07:00:00') });
    expect(only(watched.wait(10_001).all())).toMatchObject({
      status: 'stale',
      statusSince: at('08:00:02'),
      readAt: at('08:00:02'),
    });
  });

  it('is the read that found the process gone, and not the time in its file', () => {
    const since = at('07:00:00');
    expect(story({ since }, { since, process: 'gone' })[1].statusSince).toBe(
      at('08:00:04')
    );
  });

  it('is what the source says for an end that it tells itself', () => {
    expect(
      story({}, { ended: true, since: at('08:00:03') })[1].statusSince
    ).toBe(at('08:00:03'));
    expect(story({}, { ended: true })[1].statusSince).toBe(at('08:00:04'));
    // Not since the request that was open at the end.
    const requests = [request({ since: at('07:00:00') })];
    expect(
      story({}, { ended: true, since: at('08:00:03'), requests })[1].statusSince
    ).toBe(at('08:00:03'));
  });
});

describe('how many requests are open', () => {
  it('is not known when the source cannot see them', () => {
    expect(story({ requests: null })[0].openRequests).toBeNull();
  });

  it('leaves out a menu of the user', () => {
    const [first] = story({ requests: [...dialog.requests, request()] });
    expect(first).toMatchObject({
      status: 'awaiting-permission',
      openRequests: 1,
    });
    expect(story(dialog)[0].openRequests).toBe(0);
  });

  it('stays as it was while the reading is old', () => {
    const watched = new Watched();
    watched.read(permission);
    expect(only(watched.wait(60_000).all())).toMatchObject({
      status: 'stale',
      lastStatus: 'awaiting-permission',
      openRequests: 1,
    });
  });
});

describe('a result that nobody read', () => {
  it.each<[string, Partial<Reading>[], string[]]>([
    ['a turn finishes', [working, finished], ['working', 'done']],
    ['it cannot say how it ended', [working, {}], ['working', 'idle']],
    [
      'the turn was stopped',
      [working, { finished: false }],
      ['working', 'idle'],
    ],
    [
      'a permission is given and the turn ends between two reads',
      [permission, finished],
      ['awaiting-permission', 'done'],
    ],
    [
      'the same, and the turn counted as over during the wait',
      [{}, permission, finished],
      ['idle', 'awaiting-permission', 'done'],
    ],
    ['the hub starts', [finished, finished], ['idle', 'idle']],
    [
      'a failed turn, then a good one',
      [{ turn: 'failed' }, finished],
      ['failed', 'done'],
    ],
    ['it stays', [working, finished, finished], ['working', 'done', 'done']],
    [
      'the next message',
      [working, finished, working],
      ['working', 'done', 'working'],
    ],
    [
      'the next turn is stopped',
      [working, finished, working, { finished: false }],
      ['working', 'done', 'working', 'idle'],
    ],
    // The end of a log can be there one read later than the end of the turn.
    [
      'the source says it one read later',
      [working, {}, finished],
      ['working', 'idle', 'done'],
    ],
    // "Not known" is not "no".
    [
      'the source cannot say it for one read',
      [working, finished, {}, finished],
      ['working', 'done', 'done', 'done'],
    ],
    [
      'the source takes it back',
      [working, finished, { finished: false }],
      ['working', 'done', 'idle'],
    ],
    [
      'nothing is known about the turn for one read',
      [finished, { turn: null }, finished],
      ['idle', 'unknown', 'idle'],
    ],
    [
      'the same, with an unread result',
      [working, finished, { turn: null }, finished],
      ['working', 'done', 'unknown', 'done'],
    ],
    [
      'a wait, then nothing is known for one read',
      [finished, { ...permission, turn: null }, { turn: null }, finished],
      ['idle', 'awaiting-permission', 'unknown', 'done'],
    ],
    [
      'the first turn that is known was over',
      [{ turn: null }, finished],
      ['unknown', 'idle'],
    ],
  ])('%s', (_what, steps, expected) => {
    expect(statuses(...steps)).toEqual(expected);
  });

  it('sees a turn between two reads only by another time', () => {
    const eight = { ...finished, since: at('08:00:00') };
    const later = { ...finished, since: at('08:00:03') };
    expect(statuses(eight, eight, later)).toEqual(['idle', 'idle', 'done']);
    expect(statuses(eight, { ...later, finished: null })).toEqual([
      'idle',
      'idle',
    ]);
    // A time that is not known is not another time.
    expect(statuses(eight, finished, eight)).toEqual(['idle', 'idle', 'idle']);
    expect(statuses(eight, finished, later)).toEqual(['idle', 'idle', 'done']);
    // An unread result does not count for the turn after it.
    expect(statuses(working, eight, { ...later, finished: null })).toEqual([
      'working',
      'done',
      'idle',
    ]);
  });

  it('comes from no menu, also when its time is another one', () => {
    const menu = { ...dialog, turn: 'over', since: at('08:00:03') } as const;
    const before = { ...finished, since: at('08:00:00') };
    const after = { ...finished, since: at('08:00:05') };
    expect(statuses(before, menu, after)).toEqual(['idle', 'idle?', 'idle']);
    expect(statuses(working, before, menu, after)).toEqual([
      'working',
      'done',
      'idle?',
      'done',
    ]);
  });

  it('ends with the session', () => {
    expect(
      statuses(working, finished, { ...finished, process: 'gone' })
    ).toEqual(['working', 'done', 'ended']);
  });
});

describe('a dialog', () => {
  it.each<[string, Partial<Reading>[], string[]]>([
    ['during a turn', [working, dialog], ['working', 'awaiting-input?']],
    ['in an idle session', [{}, dialog], ['idle', 'idle?']],
    ['at the first look', [dialog], ['idle?']],
    [
      'after a first look that says nothing about the turn',
      [{ turn: null }, dialog],
      ['unknown', 'idle?'],
    ],
    ['at the first look, in a turn', [{ ...dialog, ...working }], ['idle?']],
    // It says that a turn ran in the reading before, so now it stopped one.
    [
      'the same, a read later',
      [{ ...dialog, ...working }, dialog],
      ['idle?', 'awaiting-input?'],
    ],
    [
      'for as long as it is open',
      [working, dialog, dialog, { ...dialog, turn: null }, {}],
      ['working', ...Array(3).fill('awaiting-input?'), 'idle'],
    ],
    [
      'after a read that says nothing about the turn',
      [working, { turn: null }, dialog],
      ['working', 'unknown', 'awaiting-input?'],
    ],
    [
      'after a wait of which the turn is not known',
      [{ ...permission, turn: null }, dialog],
      ['awaiting-permission', 'awaiting-input?'],
    ],
    [
      'and the turn finishes',
      [working, dialog, finished],
      ['working', 'awaiting-input?', 'done'],
    ],
    [
      'opened anew after the turn was over',
      [working, dialog, {}, dialog],
      ['working', 'awaiting-input?', 'idle', 'idle?'],
    ],
  ])('%s', (_what, steps, expected) => {
    expect(statuses(...steps)).toEqual(expected);
  });

  it('that stopped a turn is counted', () => {
    expect(story(working, dialog)[1].openRequests).toBe(1);
  });
});

describe('whether it is a guess', () => {
  it.each<[string, Partial<Reading>, boolean]>([
    ['the start time matches', {}, true],
    ['it was inferred', { verified: false }, false],
    ['the start time was not compared', { process: 'unchecked' }, false],
    ['there is no start time to compare', { startTime: null }, false],
    ['nobody looked at the process', { process: null }, false],
    ['there is no process', { pid: null, process: null }, true],
    ['no PID, so nothing to say about a process', { pid: null }, true],
  ])('%s', (_what, change, verified) => {
    expect(story(change)[0]).toMatchObject({ status: 'idle', verified });
  });
});

describe('the end of a session', () => {
  const over: [string, Partial<Reading>][] = [
    ['its process is gone', { process: 'gone' }],
    ['its PID is another process', { process: 'replaced' }],
    ['its source says so', { ended: true }],
  ];

  it.each(over)('%s: nothing of it is open', (_what, change) => {
    const [, second] = story(permission, { ...permission, ...change });
    expect(second).toMatchObject({
      status: 'ended',
      verified: true,
      lastStatus: null,
      openRequests: 0,
    });
  });

  it.each(over)('%s: it is final', (_what, change) => {
    const watched = new Watched();
    watched.read(working);
    const { id } = only(watched.read(change));
    expect(only(watched.read(working))).toMatchObject({ id, status: 'ended' });
    expect(only(watched.read({}))).toMatchObject({ status: 'ended' });
    expect(only(watched.wait(3_600_000).all())).toMatchObject({
      status: 'ended',
      readAt: at('08:00:04'),
    });
  });

  it.each(over)('%s at the first look: it is not shown', (_what, change) => {
    const watched = new Watched();
    expect(watched.read(change)).toEqual([]);
    expect(watched.read(change)).toEqual([]);
    expect(watched.held).toEqual([]);
  });

  it('is not forgotten by one read that cannot compare the start time', () => {
    const watched = new Watched();
    watched.read({ process: 'replaced' });
    expect(watched.read({ startTime: null, process: 'unchecked' })).toEqual([]);
    expect(watched.read({ process: 'replaced' })).toEqual([]);
    // The next session with this PID is another one.
    expect(only(watched.read({ startTime: LATER })).status).toBe('idle');
  });

  it('needs a process, or the word of the source', () => {
    const cloud = { pid: null, startTime: null } as const;
    expect(only(new Watched().read({ ...cloud, process: 'gone' })).status).toBe(
      'idle'
    );
    const watched = new Watched();
    watched.read({ ...cloud, process: null });
    // A source that has no PID cannot say that the PID is gone.
    expect(only(watched.read({ ...cloud, process: 'gone' })).status).toBe(
      'idle'
    );
    expect(only(watched.read({ ...cloud, ended: true })).status).toBe('ended');
  });
});

describe('a session that is not in the list', () => {
  it('waits all the time when it is back in the next read', () => {
    const watched = new Watched();
    const { id } = only(watched.read(permission));
    const missing = [{ id, process: 'running' } as const];
    expect(only(watched.took(found([], { missing })))).toMatchObject({
      id,
      status: 'awaiting-permission',
      readAt: at('08:00:02'),
    });
    expect(only(watched.read(permission))).toMatchObject({
      id,
      status: 'awaiting-permission',
      readAt: at('08:00:06'),
    });
  });

  it.each([null, 'unchecked', 'running'] as const)(
    'gets old, and does not end, with the process %s',
    (process) => {
      const watched = new Watched();
      const { id } = only(watched.read(permission));
      for (let i = 0; i < 6; i += 1)
        watched.took(found([], { missing: [{ id, process }] }));
      expect(only(watched.all())).toMatchObject({
        status: 'stale',
        lastStatus: 'awaiting-permission',
      });
    }
  );

  it.each(['gone', 'replaced'] as const)(
    'ends when its process is %s',
    (process) => {
      const watched = new Watched();
      const { id } = only(watched.read(permission));
      expect(
        only(watched.took(found([], { missing: [{ id, process }] })))
      ).toMatchObject({
        status: 'ended',
        openRequests: 0,
        statusSince: at('08:00:04'),
        readAt: at('08:00:04'),
      });
    }
  );

  it('has ended when that was first seen, and not later', () => {
    const watched = new Watched();
    const { id } = only(watched.read({}));
    const what = found([], { missing: [{ id, process: 'gone' }] });
    watched.took(what);
    expect(only(watched.took(what)).statusSince).toBe(at('08:00:04'));
  });

  it('gets old when nobody says anything about it', () => {
    const watched = new Watched();
    watched.read(permission);
    for (let i = 0; i < 6; i += 1) watched.read({});
    expect(only(watched.read({})).status).toBe('idle');
    for (let i = 0; i < 6; i += 1) watched.took(found([]));
    expect(only(watched.all()).status).toBe('stale');
  });

  it('does not end when the folder of its agent is not there', () => {
    const watched = new Watched();
    const { id } = only(watched.read(permission));
    expect(only(watched.took({ absent: true, missing: [] })).status).toBe(
      'awaiting-permission'
    );
    const gone = [{ id, process: 'gone' } as const];
    expect(only(watched.took({ absent: true, missing: gone })).status).toBe(
      'ended'
    );
  });

  it('cannot be missing and in the list: the reading counts', () => {
    const watched = new Watched();
    const { id } = only(watched.read({}));
    expect(
      only(
        watched.took(
          found([reading(permission)], { missing: [{ id, process: 'gone' }] })
        )
      ).status
    ).toBe('awaiting-permission');
  });

  it('is not one that nobody holds', () => {
    const watched = new Watched();
    watched.read({});
    const missing = [
      { id: '00000000-0000-8000-8000-000000000000', process: 'gone' } as const,
    ];
    expect(only(watched.took(found([], { missing }))).status).toBe('idle');
  });

  it('without a process does not end by one that is gone', () => {
    const watched = new Watched();
    const { id } = only(watched.read({ pid: null, startTime: null }));
    expect(
      only(watched.took(found([], { missing: [{ id, process: 'gone' }] })))
        .status
    ).toBe('idle');
  });
});

describe('an ended session that is not shown any more', () => {
  const ended = () => {
    const watched = new Watched();
    watched.read({});
    const { id } = only(watched.read({ process: 'gone' }));
    return { watched, id };
  };

  it('does not come back while its source lists it', () => {
    const { watched, id } = ended();
    expect(watched.sessions.dismiss(id)).toBe(true);
    expect(watched.all()).toEqual([]);
    for (let i = 0; i < 3; i += 1) {
      // Whatever its source says: the end was final.
      expect(watched.read(working)).toEqual([]);
      expect(watched.read({ process: 'gone' })).toEqual([]);
      expect(watched.took(found([], { notRead: [notRead()] }))).toEqual([]);
      expect(watched.took({ absent: true, missing: [] })).toEqual([]);
    }
  });

  it('takes no other session with it', () => {
    const watched = new Watched();
    watched.read({}, { pid: 13 });
    const [first, second] = watched.read({ process: 'gone' }, { pid: 13 });
    expect(watched.sessions.dismiss(first.id)).toBe(true);
    expect(only(watched.all()).id).toBe(second.id);
  });

  it('does not come back when it was missing from the list for a few reads', () => {
    const { watched, id } = ended();
    watched.sessions.dismiss(id);
    // Its PID is another program now, and nobody could read a start time.
    const back = { startTime: null, process: 'unchecked' } as const;
    for (let i = 0; i < 3; i += 1) {
      for (let missed = 0; missed < 9; missed += 1) watched.took(found([]));
      expect(watched.read(back)).toEqual([]);
    }
  });

  it('is forgotten when its file is gone for good', () => {
    const { watched, id } = ended();
    watched.sessions.dismiss(id);
    for (let missed = 0; missed < 10; missed += 1) watched.took(found([]));
    // Nothing tells it from a new one, and its process runs. The id was given once, though.
    const next = only(watched.read(working));
    expect(next.status).toBe('working');
    expect(next.id).not.toBe(id);
  });

  it('is not in the way of the next session with its PID', () => {
    const { watched, id } = ended();
    watched.sessions.dismiss(id);
    const next = only(watched.read({ ...working, startTime: LATER }));
    expect(next.status).toBe('working');
    expect(next.id).not.toBe(id);
  });

  it('is only one that has ended', () => {
    const watched = new Watched();
    const { id } = only(watched.read(permission));
    expect(watched.sessions.dismiss(id)).toBe(false);
    expect(watched.sessions.dismiss('nobody')).toBe(false);
    expect(only(watched.all()).status).toBe('awaiting-permission');
  });
});

describe('which session it is', () => {
  it('is another one with a reused PID', () => {
    const watched = new Watched();
    const old = only(watched.read(permission));
    const both = watched.took(
      found([reading({ ...working, startTime: LATER, agentId: 'b' })], {
        missing: [{ id: old.id, process: 'replaced' }],
      })
    );
    expect(both.map((s) => s.status)).toEqual(['ended', 'working']);
    expect(both[1].id).not.toBe(old.id);
  });

  it('is another one with a reused PID and no start time, by its id', () => {
    const watched = new Watched();
    watched.read({});
    watched.read({ process: 'gone' });
    const next = { ...permission, startTime: null, agentId: 'b' };
    expect(watched.read(next).map((s) => s.status)).toEqual([
      'ended',
      'awaiting-permission',
    ]);
  });

  it('never gets the id of another one, which had less of a name at first', () => {
    const watched = new Watched();
    const less = { startTime: null, agentId: null } as const;
    const first = only(watched.read(less));
    watched.read({ agentId: null });
    watched.read({ agentId: null, process: 'gone' });
    // The next session with that PID: at first only its start time is read, then all but that.
    watched.took(
      found([], {
        notRead: [notRead({ startTime: LATER, process: 'running' })],
      })
    );
    const both = watched.read({ ...permission, ...less });
    expect(both.map((s) => [s.status, s.verified])).toEqual([
      ['ended', true],
      ['awaiting-permission', false],
    ]);
    expect(both[0].id).toBe(first.id);
    expect(both[1].id).not.toBe(first.id);
    // It is named by its process, so it is the same one after a restart of the hub.
    const restarted = new Watched();
    expect(only(restarted.read({ startTime: LATER, agentId: null })).id).toBe(
      both[1].id
    );
    expect(watched.held).toEqual([
      { id: both[1].id, pid: 12, startTime: LATER, agentId: null },
    ]);
  });

  it('never gets an id that was given before, also of one that is forgotten', () => {
    const watched = new Watched();
    const less = { startTime: null, agentId: 'a' } as const;
    const ids: string[] = [];
    for (let n = 0; n < 3; n += 1) {
      ids.push(only(watched.read({ ...less })).id);
      watched.read({ ...less, process: 'gone' });
      watched.sessions.dismiss(ids[n]);
      for (let missed = 0; missed < 10; missed += 1) watched.took(found([]));
    }
    expect(new Set(ids).size).toBe(3);
  });

  it('is never two with one id, also when an ended process starts a new chat', () => {
    const watched = new Watched();
    watched.read({});
    watched.read({ process: 'gone' });
    expect(only(watched.read({ agentId: 'b' })).status).toBe('ended');
  });

  it('is the same without the start time in one read, as a guess', () => {
    const watched = new Watched();
    const first = only(watched.read(permission));
    expect(
      only(watched.read({ ...permission, startTime: null }))
    ).toMatchObject({
      id: first.id,
      status: 'awaiting-permission',
      verified: false,
      readAt: at('08:00:04'),
    });
    // Its name did not get weaker.
    expect(watched.held).toEqual([
      { id: first.id, pid: 12, startTime: START, agentId: 'a' },
    ]);
    expect(only(watched.read(permission))).toMatchObject({
      id: first.id,
      verified: true,
    });
  });

  it('keeps its id when a part is known later', () => {
    const watched = new Watched();
    const first = only(watched.read({ startTime: null, agentId: null }));
    watched.read({ startTime: null });
    expect(only(watched.read({})).id).toBe(first.id);
    expect(watched.held).toEqual([
      { id: first.id, pid: 12, startTime: START, agentId: 'a' },
    ]);
  });

  it('is the same in a new chat of the same process', () => {
    const watched = new Watched('one');
    const first = only(watched.read({}));
    expect(only(watched.read({ agentId: 'b' })).id).toBe(first.id);
    expect(watched.held[0].agentId).toBe('b');
  });

  it('is two in a process that can hold several', () => {
    const watched = new Watched('many');
    const both = watched.read(permission, { agentId: 'b' });
    expect(both.map((s) => s.status)).toEqual(['awaiting-permission', 'idle']);
    expect(both[0].id).not.toBe(both[1].id);
    expect(watched.read({ agentId: 'b' }, permission)).toMatchObject([
      { id: both[0].id, status: 'awaiting-permission' },
      { id: both[1].id, status: 'idle' },
    ]);
  });

  it('is the one that was read last, when it can be two', () => {
    const watched = new Watched('one');
    const [a, b] = watched.read(
      { startTime: null, agentId: 'a' },
      { startTime: null, agentId: 'b' }
    );
    const now = { ...working, startTime: null, agentId: null };
    const told = (list: ReturnType<typeof watched.read>) =>
      list.map((s) => [s.id, s.status]);
    watched.read({ startTime: null, agentId: 'b' });
    expect(told(watched.read(now))).toEqual([
      [a.id, 'idle'],
      [b.id, 'working'],
    ]);
    watched.read({ startTime: null, agentId: 'a' });
    expect(told(watched.read(now))).toEqual([
      [a.id, 'working'],
      [b.id, 'working'],
    ]);
  });
});

describe('one entry that cannot be read', () => {
  const take = (watched: Watched, what: Parameters<Watched['took']>[0]) =>
    watched.wait(2000).sessions.take(what, watched.now);
  const thirteen = { pid: 13, startTime: LATER, agentId: 'b' };

  it('costs no other session its reading', () => {
    const watched = new Watched();
    watched.read(permission);
    const shown = watched.took(
      found([reading(permission)], { notRead: [notRead({ pid: 13 })] })
    );
    expect(shown).toMatchObject([
      { status: 'awaiting-permission', readAt: at('08:00:04') },
      {
        status: 'unknown',
        verified: true,
        lastStatus: null,
        statusSince: null,
        openRequests: null,
        surface: null,
        project: null,
        title: null,
        branch: null,
      },
    ]);
  });

  it('keeps what was read of it, with the time of that reading', () => {
    const watched = new Watched();
    watched.read(working);
    const broken = found([], { notRead: [notRead()] });
    expect(only(watched.took(broken))).toMatchObject({
      status: 'working',
      readAt: at('08:00:02'),
    });
    for (let i = 0; i < 6; i += 1) watched.took(broken);
    expect(only(watched.all())).toMatchObject({
      status: 'stale',
      lastStatus: 'working',
    });
  });

  it('is `unknown` for as long as it was never read, and not old', () => {
    const watched = new Watched();
    const broken = found([], { notRead: [notRead()] });
    const first = only(watched.took(broken));
    expect(first).toMatchObject({ status: 'unknown', readAt: at('08:00:02') });
    watched.wait(60_000);
    expect(only(watched.took(broken))).toEqual(first);
    expect(only(watched.wait(60_000).all())).toEqual(first);
  });

  it('gives its place to the session, once that can be read', () => {
    const watched = new Watched();
    const first = only(watched.took(found([], { notRead: [notRead()] })));
    const now = only(watched.read({ ...finished }));
    expect(now.id).not.toBe(first.id);
    // This is the first look at it, so nothing is unread.
    expect(now.status).toBe('idle');
  });

  it.each(['gone', 'replaced'] as const)(
    'ends when its process is %s',
    (process) => {
      const watched = new Watched();
      expect(
        watched.took(found([], { notRead: [notRead({ process })] }))
      ).toEqual([]);
      watched.read(permission);
      expect(
        only(watched.took(found([], { notRead: [notRead({ process })] })))
          .status
      ).toBe('ended');
    }
  );

  it('that was never read ends too, and does not come back', () => {
    const watched = new Watched();
    watched.took(found([], { notRead: [notRead()] }));
    expect(only(watched.read({ process: 'gone' })).status).toBe('ended');
    expect(only(watched.read({ process: 'gone' })).status).toBe('ended');
  });

  it('is not shown without a PID, and is told', () => {
    const watched = new Watched();
    const faults = take(
      watched,
      found([reading({ pid: null, agentId: null })], {
        notRead: [notRead({ pid: null, agentId: 'c' })],
      })
    );
    expect(watched.all()).toEqual([]);
    expect(faults).toEqual([{ reason: 'unnamed', pid: null, field: null }]);
  });

  it('without a PID still belongs to the session with its id', () => {
    const watched = new Watched();
    const cloud = { pid: null, startTime: null, process: null } as const;
    watched.read({ ...cloud, agentId: 'c' });
    const broken = [notRead({ ...cloud, agentId: 'c' })];
    expect(only(watched.took(found([], { notRead: broken }))).status).toBe(
      'idle'
    );
  });

  it('is a chat without an id, next to one with an id', () => {
    const watched = new Watched('many');
    const list = found([reading(permission), reading({ agentId: null })]);
    const shown = watched.took(list);
    expect(shown.map((s) => s.status)).toEqual([
      'awaiting-permission',
      'unknown',
    ]);
    expect(take(watched, list)).toEqual([
      { reason: 'unnamed', pid: 12, field: null },
    ]);
    expect(watched.all().map((s) => s.id)).toEqual(shown.map((s) => s.id));
    // The agent has given its id.
    expect(watched.read(permission, { agentId: 'b' })).toMatchObject([
      { status: 'awaiting-permission' },
      { status: 'idle' },
    ]);
  });

  it('is not the chat that has ended in the same process', () => {
    const watched = new Watched('many');
    watched.read({});
    const shown = watched.read({ ended: true }, { agentId: null });
    expect(shown.map((s) => s.status)).toEqual(['ended', 'unknown']);
    // Also when that one is not in the list any more.
    expect(watched.read({ agentId: null }).map((s) => s.status)).toEqual([
      'ended',
      'unknown',
    ]);
    const later = new Watched('many');
    later.read({});
    later.read({ ended: true });
    expect(later.read({ agentId: null }).map((s) => s.status)).toEqual([
      'ended',
      'unknown',
    ]);
    // This one is, by its id.
    const broken = found([], { notRead: [notRead({ agentId: 'a' })] });
    const second = new Watched('many');
    second.read({});
    second.read({ ended: true });
    expect(only(second.took(broken)).status).toBe('ended');
  });

  it('that has ended stays, next to a new session with its PID', () => {
    const watched = new Watched();
    watched.took(found([], { notRead: [notRead()] }));
    watched.took(found([], { notRead: [notRead({ process: 'gone' })] }));
    expect(
      watched.read({ ...working, startTime: LATER }).map((s) => s.status)
    ).toEqual(['ended', 'working']);
  });

  it('can be the chat that is missing from the list', () => {
    const watched = new Watched('many');
    const [a, b] = watched.read(permission, { agentId: 'b' });
    const shown = watched.read(permission, { agentId: null });
    expect(shown.map((s) => [s.id, s.readAt])).toEqual([
      [a.id, at('08:00:04')],
      [b.id, at('08:00:02')],
    ]);
  });

  it('is no second session where a process is one', () => {
    const watched = new Watched('one');
    expect(
      only(watched.took(found([reading()], { notRead: [notRead()] }))).status
    ).toBe('idle');
  });

  it('is a session that came twice in one read: neither counts', () => {
    const watched = new Watched();
    const twice = found([reading(working), reading(), reading(thirteen)]);
    expect(take(watched, twice)).toEqual([
      { reason: 'twice', pid: 12, field: null },
    ]);
    expect(
      watched
        .all()
        .map((s) => s.status)
        .sort()
    ).toEqual(['idle', 'unknown']);

    const second = new Watched();
    second.read(permission);
    expect(only(second.read(working, {}))).toMatchObject({
      status: 'awaiting-permission',
      readAt: at('08:00:02'),
    });
  });
});

describe('fresh and old', () => {
  const seen = () => {
    const watched = new Watched();
    watched.read(permission);
    return watched;
  };

  it('is fresh for as long as the source says, and not longer', () => {
    const watched = seen();
    expect(only(watched.wait(10_000).all()).status).toBe('awaiting-permission');
    expect(only(watched.wait(1).all())).toMatchObject({
      status: 'stale',
      lastStatus: 'awaiting-permission',
      verified: true,
    });
  });

  it('comes back with the next good reading', () => {
    const watched = seen().wait(60_000);
    expect(only(watched.read(working)).status).toBe('working');
  });

  it('does not trust a clock that is set back', () => {
    const watched = seen();
    watched.wall -= 30 * 60_000;
    // It would be young again only when the clock has caught up.
    expect(only(watched.all()).status).toBe('stale');
    expect(only(watched.read(permission)).status).toBe('awaiting-permission');
    watched.wait(10_001);
    expect(only(watched.all()).status).toBe('stale');
  });

  it('does not trust a clock that is set back a little, again and again', () => {
    const watched = seen();
    for (let i = 0; i < 11; i += 1) {
      watched.wait(1000);
      watched.wall -= 1000;
    }
    expect(only(watched.all()).status).toBe('stale');
  });

  it('is old when the clock is set forward, until the next reading', () => {
    const watched = seen();
    watched.wall += 30 * 60_000;
    expect(only(watched.all()).status).toBe('stale');
    expect(only(watched.read(permission)).status).toBe('awaiting-permission');
  });

  it('is old when the machine slept, although the other clock stood still', () => {
    const watched = seen();
    watched.wall += 3_600_000;
    expect(only(watched.all())).toMatchObject({
      status: 'stale',
      lastStatus: 'awaiting-permission',
      readAt: at('08:00:02'),
    });
  });
});
