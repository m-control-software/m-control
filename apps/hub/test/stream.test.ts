import type {
  AgentSession,
  Device,
  Notice,
  StreamMessage,
} from '@m-control/contracts';
import { CONTRACT_VERSION } from '@m-control/contracts';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { newCursors } from '../src/adapters/cursor';
import { Board, RING_SIZE } from '../src/app/board';
import { noticesOf } from '../src/app/notices';
import { EventStream } from '../src/app/stream';
import { HUB, deviceOf, idOf, knownOf, sessionOf } from './entities';

/** The stream without a WebSocket: what a device gets, and when. */

const here = deviceOf(1, 'this-machine', 'status', 'content', 'admin');
const elsewhere = deviceOf(2, 'elsewhere', 'status', 'content');

const STARTED = '2026-12-30T08:00:00.000Z';

let board: Board;
let stream: EventStream;
let notResumed: unknown[];

beforeEach(() => {
  board = new Board();
  notResumed = [];
  stream = streamOf(board);
});

const streamOf = (of: Board, notices: Notice[] = [], isDemo = false) =>
  new EventStream({
    board: of,
    hubId: HUB,
    startedAt: STARTED,
    isDemo,
    notices,
    cursors: newCursors(),
    onNotResumed: (...what) => notResumed.push(what),
  });

/** One connection of a client, and all that it got. */
function connect(device: Device, cursor: string | null = null) {
  const got: StreamMessage[] = [];
  const faults: unknown[] = [];
  const leave = stream.open(device, cursor, {
    send: (message) => got.push(message),
    fail: (fault) => faults.push(fault),
  });
  return {
    got,
    faults,
    leave,
    /** The last cursor that it got, or the one that it came with. */
    cursor: () =>
      got.reduce(
        (last, message) => ('cursor' in message ? message.cursor : last),
        cursor
      ),
  };
}
const short = (messages: StreamMessage[]) =>
  messages.map((message) => {
    switch (message.type) {
      case 'start':
        return `start, resumed ${message.resumed}`;
      case 'snapshot':
        return `snapshot of ${message.sessions.length} and ${message.devices.length}`;
      case 'changed':
        return message.topic === 'settings'
          ? 'changed settings'
          : `changed ${message.topic} ${Number(message.entity.id.slice(-12))}`;
      case 'gone':
        return `gone ${message.topic} ${Number(message.id.slice(-12))}`;
    }
  });
const full = (n: number, more: Partial<AgentSession> = {}) =>
  sessionOf(n, { sensitivity: 'full', ...more });

describe('a client without a cursor', () => {
  it('gets start, everything it may see, and then the changes', () => {
    board.putSession(sessionOf(1));
    board.putSession(full(2));
    board.putDevice(knownOf(5));
    const client = connect(here);
    expect(client.got).toEqual([
      {
        type: 'start',
        contractVersion: CONTRACT_VERSION,
        hubId: HUB,
        startedAt: STARTED,
        demo: false,
        resumed: false,
        notices: [],
      },
      {
        type: 'snapshot',
        cursor: expect.any(String),
        sessions: [sessionOf(1), full(2)],
        devices: [knownOf(5)],
        // Nobody has put them on this board.
        settings: null,
      },
    ]);
    board.putSession(full(2, { status: 'idle' }));
    board.removeSession(HUB, idOf(2));
    expect(short(client.got.slice(2))).toEqual([
      'changed sessions 2',
      'gone sessions 2',
    ]);
    expect(notResumed).toEqual([]);
  });

  it('gets no list of devices without admin, and no session without status', () => {
    board.putSession(full(1));
    board.putDevice(knownOf(5));
    const admin = connect(deviceOf(3, 'this-machine', 'admin'));
    expect(short(connect(elsewhere).got)[1]).toBe('snapshot of 1 and 0');
    expect(short(admin.got)[1]).toBe('snapshot of 0 and 1');
    board.putSession(full(1, { status: 'idle' }));
    board.putDevice(knownOf(6));
    expect(short(admin.got.slice(2))).toEqual(['changed devices 6']);
  });
});

describe('a device that is removed', () => {
  it('is gone for whoever sees the devices, and is in no snapshot after that', () => {
    board.putDevice(knownOf(5));
    board.putDevice(knownOf(6));
    const admin = connect(here);
    const other = connect(deviceOf(3, 'this-machine', 'status'));
    board.removeDevice(HUB, idOf(5));
    // Nobody is there with this id, so there is nothing to say.
    board.removeDevice(HUB, idOf(5));
    expect(admin.got.slice(2)).toEqual([
      {
        type: 'gone',
        topic: 'devices',
        cursor: expect.any(String),
        hubId: HUB,
        id: idOf(5),
      },
    ]);
    expect(other.got).toHaveLength(2);
    expect(admin.faults).toEqual([]);
    expect(short(connect(here).got)[1]).toBe('snapshot of 0 and 1');
  });

  it('is told to a client that was not there, when it goes on from its cursor', () => {
    board.putDevice(knownOf(5));
    const before = connect(here);
    before.leave();
    board.removeDevice(HUB, idOf(5));
    expect(short(connect(here, before.cursor()).got)).toEqual([
      'start, resumed true',
      'gone devices 5',
    ]);
    // Nobody hears of one that came and went meanwhile, as of a session.
    board.putDevice(knownOf(6));
    board.removeDevice(HUB, idOf(6));
    expect(short(connect(here, before.cursor()).got)).toEqual([
      'start, resumed false',
      'snapshot of 0 and 0',
    ]);
  });
});

it('says to every device, each time, that the sessions are made up', () => {
  stream = streamOf(board, [], true);
  const first = connect(here);
  for (const client of [
    first,
    connect(elsewhere),
    connect(here, first.cursor()),
  ])
    expect(client.got[0]).toMatchObject({ type: 'start', demo: true });
});

describe('what was wrong when the hub started', () => {
  const notices: Notice[] = [
    { kind: 'store-replaced' },
    { kind: 'devices-lost' },
  ];
  const told = (client: ReturnType<typeof connect>) =>
    client.got[0].type === 'start' ? client.got[0].notices : undefined;

  it('is told to a device with admin, each time that it connects', () => {
    stream = streamOf(board, notices);
    const first = connect(here);
    expect(told(first)).toEqual(notices);
    const again = connect(here, first.cursor());
    expect(short(again.got)).toEqual(['start, resumed true']);
    expect(told(again)).toEqual(notices);
    // By this a client knows that it is still the start that it has told about.
    expect(again.got[0]).toMatchObject({ startedAt: STARTED });
  });

  it('is one notice for each thing, without a path', () => {
    const good = {
      storeReplaced: null,
      lostDevices: null,
      devicesFault: null,
      configNotUsed: false,
    };
    expect(noticesOf(good)).toEqual([]);
    expect(
      noticesOf({
        storeReplaced: '/a',
        lostDevices: '/b',
        devicesFault: 'EIO',
        configNotUsed: true,
      })
    ).toEqual([
      { kind: 'store-replaced' },
      { kind: 'devices-lost' },
      { kind: 'devices-not-opened' },
      { kind: 'config-not-used' },
    ]);
  });

  it('is told to nobody else', () => {
    stream = streamOf(board, notices);
    expect(told(connect(elsewhere))).toEqual([]);
    expect(told(connect(deviceOf(4, 'this-machine', 'status')))).toEqual([]);
  });
});

describe('a client that comes back', () => {
  it('gets every change that it missed, one by one, and no snapshot', () => {
    board.putSession(full(1));
    const first = connect(here);
    first.leave();
    for (const status of ['idle', 'working', 'done'] as const)
      board.putSession(full(1, { status }));
    const second = connect(here, first.cursor());
    expect(first.got).toHaveLength(2);
    expect(short(second.got)).toEqual([
      'start, resumed true',
      ...Array(3).fill('changed sessions 1'),
    ]);
    board.putSession(full(2));
    expect(short(second.got).at(-1)).toBe('changed sessions 2');
  });

  it('gets only start when nothing has changed', () => {
    const first = connect(here);
    first.leave();
    expect(short(connect(here, first.cursor()).got)).toEqual([
      'start, resumed true',
    ]);
  });

  it('gets gone for what it may not see any more', () => {
    board.putSession(full(1));
    const first = connect(elsewhere);
    first.leave();
    board.putSession(sessionOf(1));
    expect(short(connect(elsewhere, first.cursor()).got)).toEqual([
      'start, resumed true',
      'gone sessions 1',
    ]);
  });

  it('gets a snapshot when more has changed than the hub keeps', () => {
    const first = connect(here);
    first.leave();
    const change = (n: number) =>
      board.putSession(full(1, { title: `title ${n}` }));
    for (let n = 0; n < RING_SIZE; n += 1) change(n);
    const second = connect(here, first.cursor());
    expect(second.got).toHaveLength(1 + RING_SIZE);
    second.leave();
    change(RING_SIZE);
    expect(short(connect(here, first.cursor()).got)).toEqual([
      'start, resumed false',
      'snapshot of 1 and 0',
    ]);
    // The number, for whoever looks for a fault. Nobody else can read it.
    expect(notResumed).toEqual([[here.id, 0]]);
  });

  it.each([
    [
      'of another run',
      () => {
        const before = stream;
        stream = streamOf(board);
        const cursor = connect(here).cursor();
        stream = before;
        return cursor;
      },
    ],
    ['of another device', () => connect(elsewhere).cursor()],
    ['that somebody made up', () => 'x'.repeat(46)],
  ])('gets a snapshot for a cursor %s', (_what, cursorOf) => {
    board.putSession(full(1));
    expect(short(connect(here, cursorOf()).got)).toEqual([
      'start, resumed false',
      'snapshot of 1 and 0',
    ]);
    expect(notResumed).toEqual([[here.id, null]]);
  });
});

describe('what was pulled back while a client was away', () => {
  /** What a client elsewhere, or another one, gets after these changes. */
  const afterwards = (changes: () => void, device = elsewhere) => {
    board.putSession(full(1, { title: 'before' }));
    const first = connect(device);
    first.leave();
    changes();
    return connect(device, first.cursor()).got;
  };
  const SECRET = { profile: 'SECRET', title: 'SECRET', branch: 'SECRET' };

  it.each<[string, () => void]>([
    [
      'becomes local-only',
      () => {
        board.putSession(full(1, SECRET));
        board.putSession(sessionOf(1, SECRET));
      },
    ],
    [
      'becomes status-only',
      () => {
        board.putSession(full(1, SECRET));
        board.putSession(
          sessionOf(1, { ...SECRET, sensitivity: 'status-only' })
        );
      },
    ],
    [
      'is new, and becomes local-only',
      () => {
        board.putSession(full(2, SECRET));
        board.putSession(sessionOf(2, SECRET));
      },
    ],
    [
      'is not shown any more',
      () => {
        board.putSession(full(1, SECRET));
        board.removeSession(HUB, idOf(1));
      },
    ],
  ])('is not sent later, when a session %s', (_what, changes) => {
    const got = afterwards(changes);
    expect(short(got)[0]).toBe('start, resumed false');
    expect(got).toHaveLength(2);
    expect(JSON.stringify(got)).not.toContain('SECRET');
    // The number is a good one, so whoever looks for a fault sees that it was not that.
    expect(notResumed).toEqual([[elsewhere.id, 1]]);
  });

  it.each<[string, () => void, string[]]>([
    [
      'only a status and a title have changed',
      () => {
        board.putSession(full(1, { status: 'idle' }));
        board.putSession(full(1, { status: 'idle', title: 'x' }));
      },
      ['changed sessions 1', 'changed sessions 1'],
    ],
    [
      'it became local-only and nothing else',
      () => board.putSession(sessionOf(1)),
      ['gone sessions 1'],
    ],
    [
      'it may see more now',
      () => {
        board.putSession(
          full(1, { title: 'before', sensitivity: 'status-only' })
        );
        board.putSession(full(1, { title: 'before' }));
      },
      ['changed sessions 1', 'changed sessions 1'],
    ],
    [
      'something changed that it never could see',
      () => {
        board.putSession(sessionOf(2, SECRET));
        board.putSession(sessionOf(2, { ...SECRET, status: 'idle' }));
        board.removeSession(HUB, idOf(2));
      },
      [],
    ],
  ])('is no reason for a snapshot when %s', (_what, changes, news) => {
    const got = afterwards(changes);
    expect(short(got)).toEqual(['start, resumed true', ...news]);
    expect(JSON.stringify(got)).not.toContain('SECRET');
  });

  it('is nothing to a device on this machine, which may see it still', () => {
    const got = afterwards(() => {
      board.putSession(full(1, SECRET));
      board.putSession(sessionOf(1, SECRET));
    }, here);
    expect(short(got)).toEqual([
      'start, resumed true',
      'changed sessions 1',
      'changed sessions 1',
    ]);
  });
});

describe('what a device may not see', () => {
  it('sends it nothing, neither then nor later', () => {
    board.putSession(sessionOf(1));
    const client = connect(elsewhere);
    expect(short(client.got)[1]).toBe('snapshot of 0 and 0');
    const statuses = ['idle', 'working'] as const;
    for (let i = 0; i < 10; i += 1)
      board.putSession(sessionOf(1, { status: statuses[i % 2] }));
    board.removeSession(HUB, idOf(1));
    board.putDevice(knownOf(5));
    expect(client.got).toHaveLength(2);
    client.leave();
    expect(short(connect(elsewhere, client.cursor()).got)).toEqual([
      'start, resumed true',
    ]);
  });

  it('is gone when it could see it before, and comes when it may', () => {
    board.putSession(full(1));
    const [far, near] = [connect(elsewhere), connect(here)];
    board.putSession(sessionOf(1));
    expect(short(far.got).at(-1)).toBe('gone sessions 1');
    expect(short(near.got).at(-1)).toBe('changed sessions 1');
    board.putSession(sessionOf(1, { status: 'idle' }));
    expect(far.got).toHaveLength(3);
    board.putSession(full(1));
    expect(short(far.got).at(-1)).toBe('changed sessions 1');
  });
});

describe('the board', () => {
  it('takes a session whose sensitivity nobody set as local-only', () => {
    const [far, near] = [connect(elsewhere), connect(here)];
    board.putSession({ ...sessionOf(1), sensitivity: null });
    // And one that does not even say that it does not know.
    board.putSession({ ...sessionOf(2), sensitivity: undefined as never });
    expect(far.got).toHaveLength(2);
    expect(
      near.got.slice(2).map((m) => m.type === 'changed' && m.entity)
    ).toEqual([sessionOf(1), sessionOf(2)]);
  });

  it('takes one that was full back when nobody says that any more', () => {
    board.putSession(full(1));
    const far = connect(elsewhere);
    board.putSession({ ...full(1), sensitivity: null });
    expect(short(far.got).at(-1)).toBe('gone sessions 1');
  });

  it('refuses what is no session, and tells nobody', () => {
    const client = connect(here);
    expect(() =>
      board.putSession(sessionOf(1, { status: 'asleep' as never }))
    ).toThrow();
    expect(client.got).toHaveLength(2);
    expect(short(connect(here).got)[1]).toBe('snapshot of 0 and 0');
  });

  it('keeps no field that the contract does not have', () => {
    board.putSession({ ...full(1), token: 'MARKER' } as never);
    board.putDevice({ ...knownOf(5), digest: 'MARKER' } as never);
    const client = connect(here);
    board.putSession({ ...full(1), status: 'idle', token: 'MARKER' } as never);
    board.putDevice({ ...knownOf(6), digest: 'MARKER' } as never);
    expect(client.got).toHaveLength(4);
    expect(JSON.stringify(client.got)).not.toContain('MARKER');
  });

  it('lets nothing out that the contract does not have, whoever added it', () => {
    vi.spyOn(board, 'all').mockImplementation((topic) =>
      topic === 'sessions' ? [{ ...full(1), token: 'MARKER' } as never] : []
    );
    const { got } = connect(here);
    expect(got[1]).toMatchObject({ sessions: [full(1)] });
    expect(JSON.stringify(got)).not.toContain('MARKER');
  });

  it('is not changed by whoever has put something there', () => {
    const session = full(1);
    board.putSession(session);
    session.title = 'later';
    expect(connect(here).got[1]).toMatchObject({ sessions: [full(1)] });
  });

  it('counts nothing that is as it was', () => {
    board.putSession(full(1));
    const first = connect(here);
    first.leave();
    for (let i = 0; i <= RING_SIZE; i += 1) board.putSession(full(1));
    board.removeSession(HUB, idOf(7));
    expect(short(connect(here, first.cursor()).got)).toEqual([
      'start, resumed true',
    ]);
  });
});

describe('a client with a fault', () => {
  it('hears of it alone, and the others get everything', () => {
    const before = connect(here);
    const faults: unknown[] = [];
    let isBroken = false;
    const leave = stream.open(here, null, {
      send() {
        if (isBroken) throw new Error('broken');
      },
      fail(fault) {
        faults.push(fault);
        leave();
      },
    });
    isBroken = true;
    const last = connect(here);
    board.putSession(full(1));
    board.putSession(full(2));
    expect(faults).toHaveLength(1);
    for (const { got } of [before, last]) expect(got).toHaveLength(4);
  });

  it('gets nothing any more when it has left', () => {
    const client = connect(here);
    client.leave();
    client.leave();
    board.putSession(full(1));
    expect(client.got).toHaveLength(2);
    expect(board.listeners).toBe(0);
  });
});
