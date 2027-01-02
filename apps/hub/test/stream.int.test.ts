import { CONTRACT_VERSION, ROUTES, type Scope } from '@m-control/contracts';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from 'vitest';
import { secrets } from '../src/adapters/secrets';
import { openMemoryStore } from '../src/adapters/store';
import { type RunningServer, startServer } from '../src/adapters/server';
import type { StreamLimits } from '../src/adapters/stream-ws';
import { Board } from '../src/app/board';
import { Devices, type StoredDevice } from '../src/app/devices';
import { health } from '../src/app/health';
import { compose } from '../src/compose';
import { HUB, idOf, sessionOf } from './entities';
import {
  frame,
  openStream,
  rawSocket,
  type Stream,
  upgradeRequest,
} from '@m-control/test-support';

/** The stream over a real port. What it says to whom, without one, is in stream.test.ts. */

const MARK = 'MARKER';
const stored = (
  n: number,
  place: string,
  ...scopes: Scope[]
): StoredDevice => ({
  id: idOf(n),
  client: 'browser',
  place,
  scopes,
  digest: secrets.digest(`mctl_${n}`),
  createdAt: '2026-12-29T10:00:00.000Z',
});
const [DASHBOARD, PHONE, HOOK, ADMIN, PLAIN] = [
  'mctl_1',
  'mctl_2',
  'mctl_3',
  'mctl_4',
  'mctl_5',
];

let board: Board;
let devices: Devices;
let server: RunningServer;
/** What would go into the log. */
let faults: unknown[][];
let notResumed: unknown[][];
let find: (credential: string) => ReturnType<Devices['find']>;
let own: string;
let made: Pick<
  ReturnType<typeof compose>,
  'streams' | 'removeDevice' | 'listDevices'
>;
let streams: { readonly size: number };
let removed: string[];

async function start(
  limits: Partial<StreamLimits> = {},
  more: StoredDevice[] = []
): Promise<void> {
  board = new Board();
  faults = [];
  notResumed = [];
  removed = [];
  devices = await Devices.open({
    list: {
      formatVersion: 1,
      hubId: HUB,
      devices: [
        stored(1, 'this-machine', 'status', 'content', 'admin'),
        stored(2, 'elsewhere', 'status', 'content'),
        stored(3, 'this-machine', 'ingest'),
        stored(4, 'this-machine', 'admin'),
        stored(5, 'this-machine', 'status'),
        ...more,
      ],
    },
    save: () => Promise.resolve(),
    secrets,
    now: () => Date.now(),
    onSignIn: (device) => board.putDevice(device),
    onNotSaved: (err) => {
      throw err;
    },
  });
  find = (credential) => devices.find(credential);
  const composed = compose({
    page: undefined,
    board,
    devices: {
      hubId: devices.hubId,
      known: () => devices.known(),
      find: (credential) => find(credential),
      all: () => devices.all(),
      remove: (id) => devices.remove(id),
      seen: (ids) => devices.seen(ids),
      isOfCommandLine: (credential) => devices.isOfCommandLine(credential),
    },
    onRemoved: ({ id }) => removed.push(id),
    actionLog: openMemoryStore().actions,
    onActionNotSaved: (route, fault) => {
      throw new Error(`${route}: ${fault}`);
    },
    routes: ROUTES,
    startedAt: STARTED,
    isDemo: false,
    notices: [],
    handlers: {
      health,
      signIn: ({ code }) => devices.signIn(code),
      changeSettings: () => {
        throw new Error('not here');
      },
      sessionConversation: () => {
        throw new Error('not here');
      },
      sessionWindow: () => {
        throw new Error('not here');
      },
      sessionFolder: () => {
        throw new Error('not here');
      },
      hookEvent: () => {
        throw new Error('not here');
      },
    },
    onFault: (...what) => faults.push(what),
    onNotResumed: (...what) => notResumed.push(what),
    limits: { closeMs: 200, ...limits },
  });
  made = composed;
  streams = made.streams;
  server = await startServer(composed.api, 0, made.streams);
  own = `127.0.0.1:${server.port}`;
}
async function restart(
  limits: Partial<StreamLimits>,
  more: StoredDevice[] = []
): Promise<void> {
  await server.stop(100);
  await start(limits, more);
}

/** The clients of a test, which end with it. */
let ends: (() => void)[];
const open = (query?: string): Stream => {
  const stream = openStream(server.port, query);
  ends.push(stream.leave);
  return stream;
};
const raw = (...parts: (string | Buffer)[]) => {
  const client = rawSocket(server.port, ...parts);
  ends.push(() => client.socket.destroy());
  return client;
};
const signedIn = async (credential: string, cursor: string | null = null) => {
  const stream = open();
  await stream.hello(credential, cursor);
  return stream;
};
const STARTED = '2026-12-30T08:00:00.000Z';
const STREAM_LINE = 'GET /api/stream HTTP/1.1';
/** The request of a good client, for whoever goes on by hand. */
const good = () => upgradeRequest(STREAM_LINE, `Host: ${own}`);
const helloOf = (credential: string, cursor: string | null = null) =>
  JSON.stringify({ type: 'hello', credential, cursor });
const full = (n: number, more = {}) =>
  sessionOf(n, { sensitivity: 'full', ...more });

/** The hub still works, and keeps nothing of clients that are gone. */
async function expectClean(): Promise<void> {
  await vi.waitFor(
    () => {
      expect(streams.size).toBe(0);
      expect(board.listeners).toBe(0);
    },
    { timeout: 5000 }
  );
  const answer = await fetch(`http://${own}/api/health`);
  expect(answer.status).toBe(200);
}

beforeEach(async () => {
  ends = [];
  await start();
});
afterEach(async () => {
  for (const end of ends) end();
  await server.stop(100);
});

describe('the request for a stream', () => {
  it.each<[string, string, string[], number]>([
    [
      'a page of another site',
      STREAM_LINE,
      ['Host: OWN', 'Origin: https://evil.test'],
      403,
    ],
    [
      'a page of another port',
      STREAM_LINE,
      ['Host: OWN', 'Origin: http://127.0.0.1:4200'],
      403,
    ],
    [
      'a page that hides its origin',
      STREAM_LINE,
      ['Host: OWN', 'Origin: null'],
      403,
    ],
    [
      'two origins',
      STREAM_LINE,
      ['Host: OWN', 'Origin: http://OWN', 'Origin: https://evil.test'],
      403,
    ],
    [
      'a site without an origin',
      STREAM_LINE,
      ['Host: OWN', 'Sec-Fetch-Site: cross-site'],
      403,
    ],
    ['a name that leads here', STREAM_LINE, ['Host: evil.test:PORT'], 403],
    ['localhost', STREAM_LINE, ['Host: localhost:PORT'], 403],
    ['a second Host', STREAM_LINE, ['Host: OWN', 'Host: evil.test'], 403],
    [
      'a second Host before it',
      STREAM_LINE,
      ['Host: evil.test', 'Host: OWN'],
      403,
    ],
    [
      'another address in the first line',
      'GET http://evil.test/api/stream HTTP/1.1',
      ['Host: OWN'],
      403,
    ],
    [
      // The adapter cannot make a request of it, so not even the gate sees it.
      'a user name in the first line',
      'GET http://x@OWN/api/stream HTTP/1.1',
      ['Host: OWN'],
      500,
    ],
    ['another path', 'GET /api/streams HTTP/1.1', ['Host: OWN'], 401],
    ['another method', 'POST /api/stream HTTP/1.1', ['Host: OWN'], 405],
    ['no Host', STREAM_LINE, [], 403],
  ])(
    'with %s gets a status and no stream',
    async (_what, line, headers, status) => {
      const fill = (text: string) =>
        text.replaceAll('OWN', own).replaceAll('PORT', String(server.port));
      // Its hello comes along, for a hub that would be too quick.
      const client = raw(
        upgradeRequest(fill(line), ...headers.map(fill)),
        frame(helloOf(DASHBOARD))
      );
      // The client stays, and the hub closes the connection all the same.
      const answer = await client.ended;
      expect(answer).toMatch(new RegExp(`^HTTP/1\\.1 ${status} `));
      expect(answer).not.toMatch(/101|"type"|evil/);
      await expectClean();
    }
  );

  it('is good from a page of the hub itself, and from a program', async () => {
    for (const headers of [
      [],
      [`Origin: http://${own}`, 'Sec-Fetch-Site: same-origin'],
    ]) {
      const client = raw(
        upgradeRequest(STREAM_LINE, `Host: ${own}`, ...headers),
        frame(helloOf(DASHBOARD))
      );
      await client.until('"snapshot"');
      client.socket.destroy();
    }
    await expectClean();
  });

  it('is answered as one of the contract when it is for no WebSocket', async () => {
    const answer = await fetch(`http://${own}/api/stream`);
    expect(answer.status).toBe(400);
    expect(await answer.json()).toMatchObject({ code: 'INVALID_REQUEST' });
    // Only the one header of two: for Node it is a request like any other.
    const half = raw(
      [STREAM_LINE, `Host: ${own}`, 'Upgrade: websocket'].join('\r\n') +
        '\r\nConnection: close\r\n\r\n'
    );
    expect(await half.ended).toMatch(/^HTTP\/1\.1 400 [^]*INVALID_REQUEST/);
    expect(faults).toEqual([]);
  });

  // Browsers and Node break the connection when nobody takes up what they offer.
  it('cannot offer a protocol of its own', async () => {
    const socket = new WebSocket(`ws://${own}/api/stream`, ['m-control']);
    const outcome = await new Promise((resolve) => {
      socket.addEventListener('open', () => resolve('open'));
      socket.addEventListener('error', () => resolve('refused'));
    });
    expect(outcome).toBe('refused');
    await expectClean();
  });

  it('cannot have an empty cursor, or one that is too long', async () => {
    const [empty, long] = [
      await signedIn(DASHBOARD, ''),
      await signedIn(DASHBOARD, 'x'.repeat(4096)),
    ];
    expect((await empty.closed).code).toBe(4400);
    expect((await long.closed).code).toBe(1009);
  });

  // Some programs offer HTTP/2 with every request, and go on with what they get.
  it('leaves an offer of another protocol to the routes', async () => {
    const client = raw(
      [
        'GET /api/health HTTP/1.1',
        `Host: ${own}`,
        'Upgrade: h2c',
        'Connection: Upgrade, close',
        '',
        '',
      ].join('\r\n')
    );
    expect(await client.ended).toMatch(/^HTTP\/1\.1 200 [^]*"status":"ok"/);
  });
});

describe('hello', () => {
  it('gets start, the snapshot, and then the changes', async () => {
    board.putSession(sessionOf(1));
    const client = await signedIn(DASHBOARD);
    expect((await client.until(2))[0]).toEqual({
      type: 'start',
      contractVersion: CONTRACT_VERSION,
      hubId: HUB,
      startedAt: STARTED,
      demo: false,
      resumed: false,
      notices: [],
    });
    expect(client.got[1]).toMatchObject({
      type: 'snapshot',
      sessions: [sessionOf(1)],
      devices: devices.known(),
    });
    board.putSession(sessionOf(1, { status: 'idle' }));
    expect((await client.until(3))[2]).toMatchObject({
      type: 'changed',
      entity: sessionOf(1, { status: 'idle' }),
    });
  });

  it.each<[string, string, number]>([
    ['that was never issued', 'mctl_nobody', 4401],
    ['with another one behind it', `${DASHBOARD}, Bearer ${DASHBOARD}`, 4401],
    ['with a line break in it', `${DASHBOARD}\n`, 4401],
    ['of a hook', HOOK, 4403],
  ])(
    'with a credential %s closes the stream',
    async (_what, credential, code) => {
      const client = await signedIn(credential);
      // Without a reason: the code says it all.
      expect(await client.closed).toEqual({ code, reason: '' });
      expect(client.got).toEqual([]);
      await expectClean();
    }
  );

  it('is enough with the scope of one topic', async () => {
    board.putSession(full(1));
    const [admin, phone] = [await signedIn(ADMIN), await signedIn(PHONE)];
    expect((await admin.until(2))[1]).toMatchObject({ sessions: [] });
    expect((await phone.until(2))[1]).toMatchObject({
      sessions: [full(1)],
      devices: [],
    });
  });

  const hello = { type: 'hello', credential: DASHBOARD, cursor: null };
  it.each<[string, unknown]>([
    ['is no JSON', `{"type":"hello","credential":"${DASHBOARD}"`],
    ['is empty', ''],
    ['is null', 'null'],
    ['is a list', [hello]],
    ['has a field too many', { ...hello, [MARK]: 1 }],
    ['has no cursor', { type: 'hello', credential: DASHBOARD }],
    ['has a number as its cursor', { ...hello, cursor: 5 }],
    ['is of another type', { ...hello, type: MARK }],
    ['is binary', new TextEncoder().encode(JSON.stringify(hello))],
  ])('that %s closes the stream with 4400', async (_what, message) => {
    const client = open();
    await client.say(message);
    expect(await client.closed).toEqual({ code: 4400, reason: '' });
    expect(client.got).toEqual([]);
    expect(faults).toEqual([]);
    await expectClean();
  });

  it('is the only message of a client', async () => {
    const client = await signedIn(DASHBOARD);
    await client.until(2);
    await client.hello(DASHBOARD);
    expect(await client.closed).toEqual({ code: 4400, reason: '' });
    board.putSession(full(1));
    expect(client.got).toHaveLength(2);
    await expectClean();
  });

  it('counts once, also when several come in one piece', async () => {
    const twice = Buffer.concat([
      frame(helloOf('mctl_nobody')),
      frame(helloOf(DASHBOARD)),
    ]);
    const client = raw(good(), twice);
    // 4401 in a frame of its own, and nothing else.
    expect((await client.ended).split('\r\n\r\n')[1]).toBe('\x88\x02\x11\x31');
  });

  it('can have 4 kB and not more', async () => {
    const text = helloOf(DASHBOARD);
    const fits = open();
    await fits.say(text + ' '.repeat(4096 - text.length));
    expect(await fits.until(2)).toHaveLength(2);
    const over = open();
    await over.say(text + ' '.repeat(4097 - text.length));
    expect(await over.closed).toMatchObject({ code: 1009 });
    expect(over.got).toEqual([]);
    // And later too.
    await fits.say(' '.repeat(5000));
    expect(await fits.closed).toMatchObject({ code: 1009 });
    await expectClean();
  });
});

describe('a stream that the hub has closed', () => {
  it('still says why when more changes before the client has answered', async () => {
    const client = raw(good(), frame(helloOf(DASHBOARD)));
    await client.until('"devices"');
    client.socket.write(frame(' '.repeat(5000)));
    let n = 0;
    const timer = setInterval(() => board.putSession(full((n += 1))), 2);
    const all = await client.ended.finally(() => clearInterval(timer));
    // 1009, in the last frame that it got.
    expect(all.endsWith('\x88\x02\x03\xf1')).toBe(true);
    await expectClean();
  });
});

describe('a client that does not say hello', () => {
  // The one test that waits as long as the hub really does.
  it('is closed after two seconds, and got nothing', async () => {
    board.putSession(full(1));
    const inQuery = open(`?credential=${DASHBOARD}&access_token=${DASHBOARD}`);
    const inHeader = raw(
      upgradeRequest(
        STREAM_LINE,
        `Host: ${own}`,
        `Authorization: Bearer ${DASHBOARD}`,
        `Cookie: credential=${DASHBOARD}`,
        `Sec-WebSocket-Protocol: ${DASHBOARD}`
      )
    );
    // Half a message is none.
    const half = raw(good(), frame('{"type":', { length: 100 }));
    await inQuery.opened;
    const since = Date.now();
    board.putSession(full(1, { status: 'idle' }));
    expect(await inQuery.closed).toEqual({ code: 4401, reason: '' });
    expect(Date.now() - since).toBeGreaterThan(1500);
    expect(inQuery.got).toEqual([]);
    for (const client of [inHeader, half]) {
      const [head, frames] = (await client.ended).split('\r\n\r\n');
      expect(head).toMatch(/^HTTP\/1\.1 101 /);
      expect(head).not.toContain(DASHBOARD);
      expect(frames).toBe('\x88\x02\x11\x31');
    }
    await expectClean();
  });
});

describe('a cursor over the wire', () => {
  it('brings what was missed, and one that is odd brings a snapshot', async () => {
    board.putSession(full(1));
    const first = await signedIn(DASHBOARD);
    await first.until(2);
    first.leave();
    await first.closed;
    for (const status of ['idle', 'working', 'done'] as const)
      board.putSession(full(1, { status }));
    const second = await signedIn(DASHBOARD, first.cursor());
    expect((await second.until(4)).map(({ type }) => type)).toEqual([
      'start',
      'changed',
      'changed',
      'changed',
    ]);
    expect(notResumed).toEqual([]);

    const phone = await signedIn(PHONE, first.cursor());
    expect((await phone.until(2)).map(({ type }) => type)).toEqual([
      'start',
      'snapshot',
    ]);
    expect(notResumed).toEqual([[idOf(2), null]]);
  });
});

describe('a client that connects while sessions change', () => {
  it('ends with the board of the hub, whatever it got first', async () => {
    let isDone = false;
    const changes = (async () => {
      for (let n = 0; !isDone; n += 1) {
        board.putSession(full(n % 9, { title: `${n}` }));
        if (n % 4 === 0) board.removeSession(HUB, idOf(n % 5));
        await new Promise((resolve) => setImmediate(resolve));
      }
    })();
    const boards = await Promise.all(
      Array.from({ length: 12 }, async (_, i) => {
        const has = new Map<string, unknown>();
        const take = (messages: Stream['got']) => {
          for (const message of messages)
            if (message.type === 'snapshot') {
              has.clear();
              for (const one of message.sessions) has.set(one.id, one);
            } else if (
              message.type === 'changed' &&
              message.topic !== 'settings'
            )
              has.set(message.entity.id, message.entity);
            else if (message.type === 'gone') has.delete(message.id);
        };
        const first = await signedIn(DASHBOARD);
        await first.until(3 + i);
        first.leave();
        await first.closed;
        take(first.got);
        const second = await signedIn(DASHBOARD, first.cursor());
        await second.until(20);
        return { has, take, second };
      })
    );
    isDone = true;
    await changes;
    // Behind everything else, for each of them.
    board.putSession(full(77));
    for (const { has, take, second } of boards) {
      await vi.waitFor(() =>
        expect(JSON.stringify(second.got.at(-1))).toContain(idOf(77))
      );
      take(second.got);
      const now = new Map(board.all('sessions').map((one) => [one.id, one]));
      expect(has).toEqual(now);
    }
  });
});

describe('a browser that signs in', () => {
  it('shows up on every screen, and on one that comes later', async () => {
    const [desk, admin, phone, off] = await Promise.all(
      [DASHBOARD, ADMIN, PHONE, DASHBOARD].map((one) => signedIn(one))
    );
    await Promise.all([desk, admin, phone, off].map((one) => one.until(2)));
    off.leave();
    await off.closed;

    const answer = await fetch(`http://${own}/api/sign-in`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code: devices.newCode() }),
    });
    const { credential, device } = (await answer.json()) as {
      credential: string;
      device: { id: string };
    };
    const added = {
      type: 'changed',
      topic: 'devices',
      cursor: expect.any(String),
      entity: {
        ...device,
        client: 'browser',
        createdAt: expect.stringMatching(/^20.*Z$/),
      },
    };
    for (const screen of [desk, admin])
      expect((await screen.until(3))[2]).toEqual(added);
    const later = await signedIn(DASHBOARD, off.cursor());
    expect((await later.until(2))[1]).toEqual(added);
    const fresh = await signedIn(credential);
    expect((await fresh.until(2))[1]).toMatchObject({
      devices: expect.arrayContaining([added.entity]),
    });

    // Something that the phone may see comes after it, so nothing was on its way.
    board.putSession(full(1));
    expect((await phone.until(3))[2]).toMatchObject({ topic: 'sessions' });
    const all = JSON.stringify([desk, admin, later, fresh].map((s) => s.got));
    expect(all).not.toContain(credential);
    expect(all).not.toContain(secrets.digest(credential));
  });
});

describe('the limits', () => {
  it('close one stream too many, and the others go on', async () => {
    await restart({ streams: 3 });
    const all = await Promise.all([signedIn(DASHBOARD), signedIn(PLAIN)]);
    // One that has not said hello counts too.
    const silent = open();
    await silent.opened;
    const over = open();
    expect(await over.closed).toEqual({ code: 1013, reason: '' });
    // Its hello is on the way already, and brings nothing any more.
    const eager = raw(good(), frame(helloOf(DASHBOARD)));
    expect((await eager.ended).split('\r\n\r\n')[1]).toBe('\x88\x02\x03\xf5');
    board.putSession(full(1));
    for (const each of all) await each.until(3);

    all[0].leave();
    await vi.waitFor(() => expect(streams.size).toBe(2));
    expect(await (await signedIn(DASHBOARD)).until(2)).toHaveLength(2);
  });

  it('cut a client that does not read, and no other one', async () => {
    const slow = raw(good(), frame(helloOf(DASHBOARD)));
    await slow.until('"snapshot"');
    slow.socket.pause();
    const quick = await signedIn(DASHBOARD);
    await quick.until(2);
    expect(streams.size).toBe(2);

    const title = 'x'.repeat(50_000);
    const count = 400;
    for (let n = 1; n <= count; n += 1) {
      board.putSession(full(n % 7, { title: `${n} ${title}` }));
      // As changes come: never all of them at once.
      if (n % 5 === 0) await quick.until(2 + n);
    }
    const numbers = (await quick.until(2 + count))
      .slice(2)
      .map((m) => m.type === 'changed' && 'title' in m.entity && m.entity.title)
      .map((text) => parseInt(String(text), 10));
    expect(numbers).toEqual(Array.from({ length: count }, (_, i) => i + 1));
    // It is cut while it still does not read, and nothing is kept for it.
    expect(streams.size).toBe(1);
    expect(board.listeners).toBe(1);
  });

  it('let a client that was cut go on from where it was', async () => {
    await restart({ waitingBytes: 1000 });
    let client = await signedIn(DASHBOARD);
    await client.until(2);
    // Far more in one go than a socket takes.
    const count = 900;
    for (let n = 1; n <= count; n += 1)
      board.putSession(full(n % 50, { title: `${n} ${'x'.repeat(9000)}` }));

    const titles: number[] = [];
    let cuts = 0;
    let taken = 2;
    let lastCursor = client.cursor();
    while (titles.at(-1) !== count) {
      try {
        const message = (await client.until(taken + 1))[taken];
        taken += 1;
        if (message.type === 'start') expect(message.resumed).toBe(true);
        else if (message.type === 'changed' && 'title' in message.entity)
          titles.push(parseInt(String(message.entity.title), 10));
        else throw new Error(`An unexpected ${message.type}`);
      } catch (err) {
        if (!String(err).includes('closed after')) throw err;
        cuts += 1;
        const cursor = client.cursor();
        client = await signedIn(DASHBOARD, cursor ?? lastCursor);
        taken = 0;
      }
      lastCursor = client.cursor() ?? lastCursor;
    }
    expect(titles).toEqual(Array.from({ length: count }, (_, i) => i + 1));
    expect(cuts).toBeGreaterThan(0);
  });
});

describe('a client that breaks the rules of a WebSocket', () => {
  it('cannot hurt the hub or another client', async () => {
    const other = await signedIn(DASHBOARD);
    await other.until(2);
    const hello = frame(helloOf(DASHBOARD));
    const odd: (string | Buffer)[][] = [
      // All in one piece, so that the frames are there before anybody listens.
      [Buffer.concat([Buffer.from(good()), Buffer.from([0xff, 0xff, 0xff])])],
      [Buffer.concat([Buffer.from(good()), hello, Buffer.from([0xff, 0xff])])],
      // Without a mask, not UTF-8, 2^62 bytes, and an end that is none.
      [good(), Buffer.from([0x81, 0x01, 0x41])],
      [good(), Buffer.from([0x81, 0x81, 0, 0, 0, 0, 0xff])],
      [
        good(),
        Buffer.from([0x81, 0xff, 0x40, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
      ],
      [good(), Buffer.from([0x88, 0x81, 0, 0, 0, 0, 0x01])],
      // No key, and a version that nobody knows.
      [good().replace(/Sec-WebSocket-Key.*\r\n/, '')],
      [good().replace('Version: 13', 'Version: 99')],
    ];
    for (const parts of odd) await raw(...parts).ended;
    // And some that leave in the middle, politely and not.
    for (const parts of [
      [good()],
      [good(), hello.subarray(0, 9)],
      [good(), hello],
    ])
      for (const leave of ['end', 'destroy', 'resetAndDestroy'] as const) {
        const client = raw(...parts);
        await client.until('\r\n\r\n');
        client.socket[leave]();
        await client.ended;
      }
    board.putSession(full(1));
    expect(await other.until(3)).toHaveLength(3);
    expect(faults).toEqual([]);
    other.leave();
    await expectClean();
  });
});

describe('a fault', () => {
  it('ends the one stream, is reported, and the others go on', async () => {
    const other = await signedIn(DASHBOARD);
    await other.until(2);
    find = () => {
      throw new Error(MARK);
    };
    const client = await signedIn(DASHBOARD);
    // None of the codes of the contract, so the client comes back.
    expect(await client.closed).toEqual({ code: 1011, reason: '' });
    expect(faults).toEqual([['stream', expect.any(Error)]]);
    board.putSession(full(1));
    expect(await other.until(3)).toHaveLength(3);
  });
});

describe('a stop', () => {
  /** What requests get. A stop that waits for it runs into the limit of the test. */
  const NEVER_MS = 600_000;

  it('ends every stream first, also of a client that does not answer', async () => {
    // So that the two that do not read are still there.
    await restart({ waitingBytes: 1e9 });
    const [one, two] = [await signedIn(DASHBOARD), await signedIn(PHONE)];
    const silent = open();
    await Promise.all([one.until(2), two.until(2), silent.opened]);
    const dead = raw(good(), frame(helloOf(DASHBOARD)));
    await dead.until('"snapshot"');
    dead.socket.pause();
    // It has said that it sends no more, and does not read the rest.
    const gone = raw(good(), frame(helloOf(DASHBOARD)));
    await gone.until('"snapshot"');
    gone.socket.pause();
    // More than the system takes for them.
    for (let n = 0; n < 150; n += 1)
      board.putSession(full(n, { title: 'x'.repeat(100_000) }));
    await Promise.all([one.until(152), two.until(152)]);
    gone.socket.end();
    // A connection that is used for requests, and asks for a stream while the hub stops.
    const late = raw(`GET /api/health HTTP/1.1\r\nHost: ${own}\r\n\r\n`);
    await late.until('"ok"');

    const stopped = server.stop(NEVER_MS);
    late.socket.write(good());
    for (const client of [one, two, silent])
      expect(await client.closed).toEqual({ code: 1001, reason: '' });
    // 200 ms of patience in these tests, and none of the time that requests have.
    await stopped;
    expect(await late.ended).not.toContain(' 101 ');
    expect(board.listeners).toBe(0);
    expect(faults).toEqual([]);
  });

  it('waits for nothing without a stream', async () => {
    await server.stop(NEVER_MS);
  });
});

describe('a device that is removed', () => {
  const openOf = (n: number) =>
    made.listDevices().find(({ id }) => id === idOf(n))?.open;
  const remove = async (n: number) => {
    const removal = made.removeDevice(idOf(n));
    if (typeof removal === 'string') throw new Error(removal);
    expect(await removal.written).toBeNull();
    return removal.ended;
  };

  it('loses every stream at once, and the others are told', async () => {
    const own = [await signedIn(DASHBOARD), await signedIn(DASHBOARD)];
    const [admin, plain] = [await signedIn(ADMIN), await signedIn(PLAIN)];
    for (const stream of [...own, admin, plain]) await stream.until(2);
    expect([1, 2, 4].map(openOf)).toEqual([2, 0, 1]);

    expect(await remove(1)).toBe(2);
    for (const stream of own) {
      expect(await stream.closed).toEqual({ code: 4401, reason: '' });
      // Not a word about itself: it learns no more than a stranger.
      expect(stream.got).toHaveLength(2);
    }
    expect((await admin.until(3))[2]).toEqual({
      type: 'gone',
      topic: 'devices',
      cursor: expect.any(String),
      hubId: HUB,
      id: idOf(1),
    });
    board.putSession(sessionOf(1));
    await plain.until(3);
    expect(plain.got[2]).toMatchObject({ topic: 'sessions' });
    expect(removed).toEqual([idOf(1)]);
    expect(openOf(1)).toBeUndefined();
    expect(made.removeDevice(idOf(1))).toBe('NO_SUCH_DEVICE');

    const again = await signedIn(DASHBOARD);
    const stranger = await signedIn('mctl_nobody');
    const answer = await again.closed;
    expect(answer).toEqual({ code: 4401, reason: '' });
    expect(answer).toEqual(await stranger.closed);
    expect(again.got).toEqual([]);
    expect(faults).toEqual([]);
  });

  it('has no stream left when many begin at that moment', async () => {
    await restart({ streams: 200 });
    for (let round = 0; round < 5; round += 1) {
      const many = Array.from({ length: 40 }, () => open());
      await Promise.all(many.map(({ opened }) => opened));
      // Half of them before, and half of them while it is removed.
      for (const stream of many) void stream.hello(DASHBOARD);
      await new Promise((resolve) => setTimeout(resolve, round));
      await remove(1);
      for (const stream of many) expect((await stream.closed).code).toBe(4401);
      expect(openOf(1)).toBeUndefined();
      expect(board.listeners).toBe(0);
      await restart({ streams: 200 });
    }
  });

  it('is not the command line, when somebody gave it the id of that one', async () => {
    const browser = stored(9, 'this-machine', 'status');
    await restart({}, [{ ...browser, client: 'cli', digest: null }, browser]);
    const [page, admin] = [await signedIn('mctl_9'), await signedIn(ADMIN)];
    const mine = await signedIn(devices.cliCredential);
    for (const stream of [page, mine, admin]) await stream.until(2);

    // Only the page of the browser counts, because that is what the user is told.
    expect(await remove(9)).toBe(1);
    expect(await page.closed).toEqual({ code: 4401, reason: '' });
    board.putSession(sessionOf(1));
    expect((await mine.until(3))[2]).toMatchObject({ topic: 'sessions' });
    expect((await admin.until(3))[2]).toMatchObject({
      type: 'changed',
      topic: 'devices',
      entity: { id: idOf(9), client: 'cli' },
    });
    expect(made.removeDevice(idOf(9))).toBe('IS_THE_COMMAND_LINE');
  });

  it('counts a stream only from its hello to its end', async () => {
    const stream = open();
    await stream.opened;
    expect(openOf(1)).toBe(0);
    await stream.hello(DASHBOARD);
    await stream.until(2);
    expect(openOf(1)).toBe(1);
    stream.leave();
    await vi.waitFor(() => expect(openOf(1)).toBe(0));
  });

  it('was here until its last stream has ended', async () => {
    const lastSeen = () => Date.parse(String(made.listDevices()[0].lastSeenAt));
    const began = Date.now();
    const stream = await signedIn(DASHBOARD);
    await stream.until(2);
    expect(lastSeen()).toBeGreaterThanOrEqual(began);
    // Long enough for a new note. That it takes less on a new day: devices.test.ts.
    const later = began + 2 * 60 * 60 * 1000;
    const clock = vi.spyOn(Date, 'now').mockReturnValue(later);
    onTestFinished(() => clock.mockRestore());
    stream.leave();
    await vi.waitFor(() => expect(lastSeen()).toBe(later));
  });

  it('does not count one that it has ended, while the client says nothing to that', async () => {
    await restart({ closeMs: 1500 });
    const client = raw(good(), frame(helloOf(DASHBOARD)));
    await client.until('"devices"');
    expect(openOf(1)).toBe(1);
    // One message too many, so the hub closes the stream. This client does not answer.
    client.socket.write(frame('{}'));
    await vi.waitFor(() => expect(openOf(1)).toBe(0), { timeout: 1000 });
    expect(streams.size).toBe(1);
    expect(await remove(1)).toBe(0);
  });

  it('notes when a device was here, when its stream begins', async () => {
    const lastSeen = (n: number) =>
      made.listDevices().find(({ id }) => id === idOf(n))?.lastSeenAt;
    expect(lastSeen(1)).toBeUndefined();
    const before = Date.now();
    const refused = await signedIn(HOOK);
    expect((await refused.closed).code).toBe(4403);
    await (await signedIn(DASHBOARD)).until(2);
    expect(Date.parse(String(lastSeen(1)))).toBeGreaterThanOrEqual(before);
    // It may see nothing, so it never had one.
    expect(lastSeen(3)).toBeUndefined();
  });
});
