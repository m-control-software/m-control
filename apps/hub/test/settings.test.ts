import { randomUUID } from 'crypto';
import {
  type Device,
  ROUTES,
  type Scope,
  type SettingsChange,
  type StreamMessage,
} from '@m-control/contracts';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { newCursors } from '../src/adapters/cursor';
import { createApi } from '../src/adapters/api';
import { secrets } from '../src/adapters/secrets';
import { type MemoryStore, openMemoryStore } from '../src/adapters/store';
import { Actions } from '../src/app/actions';
import { Board } from '../src/app/board';
import { health } from '../src/app/health';
import { Settings } from '../src/app/settings';
import { EventStream } from '../src/app/stream';
import { addressOf } from '../src/domain/gate';
import { HUB, deviceOf } from './entities';

/** The settings that all screens share: through the real API and the real SQL, with a store in memory. */

const ADDRESS = addressOf(29641);
const DEVICES: Record<string, Device> = {
  one: deviceOf(1, 'this-machine', 'status', 'content', 'admin'),
  two: deviceOf(2, 'this-machine', 'status', 'content', 'admin'),
  // As the command line: it sees the settings, and may not change them.
  cli: deviceOf(3, 'this-machine', 'status', 'content', 'control'),
};

let store: MemoryStore;
let board: Board;
let settings: Settings;
let stream: EventStream;
let api: ReturnType<typeof createApi>;
/** The names of the settings that a start could not use. */
let notUsed: string[];
let faults: string[];

/** A hub that starts over the same store. */
function start(defaults?: { alertMin: number; takeoverMin: number }): void {
  notUsed = [];
  board = new Board();
  settings = new Settings({
    kept: store.settings,
    board,
    hubId: HUB,
    onNotUsed: (name) => void notUsed.push(name),
    defaults,
  });
  stream = new EventStream({
    board,
    hubId: HUB,
    startedAt: '2027-01-01T08:00:00.000Z',
    isDemo: false,
    notices: [],
    cursors: newCursors(),
    onNotResumed: () => undefined,
  });
  api = createApi(
    ROUTES,
    {
      health,
      signIn: () => {
        throw new Error('not here');
      },
      changeSettings: (change) => settings.change(change),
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
    {
      find: (credential) => DEVICES[credential],
      onFault: (route) => void faults.push(route),
      actions: new Actions({
        log: store.actions,
        digest: secrets.digest,
        clientOf: () => 'browser',
        onNotSaved: () => undefined,
      }),
    }
  );
}

beforeEach(() => {
  store = openMemoryStore();
  faults = [];
  start();
});
afterEach(() => {
  store.close();
});

/** Both limits as every new client gets them. */
const limits = () => {
  const { got } = listen('cli');
  const [, snapshot] = got;
  if (snapshot.type !== 'snapshot' || snapshot.settings === null)
    throw new Error('There are no settings.');
  const { alertMin, takeoverMin } = snapshot.settings;
  return [alertMin, takeoverMin];
};
const rows = () =>
  Object.fromEntries(
    store.db
      .prepare('SELECT name, value FROM settings')
      .all()
      .map(({ name, value }) => [name, value])
  );
const setRows = (values: Record<string, string>) => {
  for (const [name, value] of Object.entries(values))
    store.db
      .prepare('INSERT INTO settings (name, value) VALUES (?, ?)')
      .run(name, value);
};
const change = (what: Omit<SettingsChange, 'idempotencyKey'>) => {
  const { alertMin, takeoverMin } = settings.change(what);
  return [alertMin, takeoverMin];
};
function listen(who: string, cursor: string | null = null) {
  const got: StreamMessage[] = [];
  const leave = stream.open(DEVICES[who], cursor, {
    send: (message) => got.push(message),
    fail: (fault) => {
      throw fault;
    },
  });
  return {
    leave,
    got,
    /** The settings of every change, in order. */
    changes: () =>
      got.flatMap((message) =>
        message.type === 'changed' && message.topic === 'settings'
          ? [[message.entity.alertMin, message.entity.takeoverMin]]
          : []
      ),
  };
}
async function send(who: string, body: object, key: string = randomUUID()) {
  const request = new Request(ADDRESS.origin + ROUTES.changeSettings.path, {
    method: 'POST',
    headers: {
      host: ADDRESS.host,
      authorization: `Bearer ${who}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ idempotencyKey: key, ...body }),
  });
  const answer = await api.fetch(request, ADDRESS);
  return {
    status: answer.status,
    body: (await answer.json()) as Record<string, unknown>,
  };
}
const failAt = (table: string) =>
  store.db.exec(
    `CREATE TEMP TRIGGER fail BEFORE INSERT ON ${table}
     BEGIN SELECT RAISE(ABORT, 'not now'); END`
  );

describe('a start of the hub', () => {
  it('says 10 and 30 when nobody has changed anything, and writes nothing', () => {
    expect(limits()).toEqual([10, 30]);
    expect(rows()).toEqual({});
    expect(notUsed).toEqual([]);
  });

  it.each<[string, Record<string, string>, number[], string[]]>([
    ['both', { alertMin: '20', takeoverMin: '45' }, [20, 45], []],
    ['only one', { takeoverMin: '45' }, [10, 45], []],
    [
      'one more that this hub does not know',
      { takeoverMin: '45', quiet: '"22:00"' },
      [10, 45],
      [],
    ],
    ['one out of range', { takeoverMin: '5000' }, [10, 30], ['takeoverMin']],
    [
      'one out of range, and the other one is good',
      { alertMin: '20', takeoverMin: '5000' },
      [20, 30],
      ['takeoverMin'],
    ],
    ['one that is no number', { alertMin: '"soon"' }, [10, 30], ['alertMin']],
    ['one that is no JSON', { alertMin: 'soon' }, [10, 30], ['alertMin']],
    [
      'two that cross',
      { alertMin: '40', takeoverMin: '20' },
      [10, 30],
      ['alertMin', 'takeoverMin'],
    ],
    [
      'two that are the same',
      { alertMin: '20', takeoverMin: '20' },
      [10, 30],
      ['alertMin', 'takeoverMin'],
    ],
    [
      'one that crosses the default of the other',
      { alertMin: '40', takeoverMin: '5000' },
      [10, 30],
      ['takeoverMin', 'alertMin'],
    ],
  ])('makes the best of a store with %s', (_what, kept, says, names) => {
    setRows(kept);
    start();
    expect(limits()).toEqual(says);
    expect(notUsed.sort()).toEqual(names.sort());
    // A newer version finds everything as it was.
    expect(rows()).toEqual(kept);
  });
});

describe('a change of the settings', () => {
  it('is of one limit, of both, or of none', () => {
    expect(change({ alertMin: 20 })).toEqual([20, 30]);
    expect(change({ takeoverMin: 60 })).toEqual([20, 60]);
    expect(change({ alertMin: 90, takeoverMin: 120 })).toEqual([90, 120]);
    expect(change({})).toEqual([90, 120]);
    expect(limits()).toEqual([90, 120]);
  });

  it('is there after a restart', () => {
    change({ takeoverMin: 45 });
    start();
    expect(limits()).toEqual([10, 45]);
  });

  it('of none writes nothing', () => {
    expect(change({})).toEqual([10, 30]);
    expect(rows()).toEqual({});
  });

  // With only the named one in the store, each of these would come back with a limit nobody chose.
  it.each<[string, object, { alertMin?: number; takeoverMin?: number }]>([
    [
      'the alert limit after two that crossed',
      { alertMin: '40', takeoverMin: '20' },
      { alertMin: 15 },
    ],
    [
      'the takeover limit after two that crossed',
      { alertMin: '40', takeoverMin: '20' },
      { takeoverMin: 60 },
    ],
    ['the alert limit before the default of the other', {}, { alertMin: 15 }],
  ])('writes both, so a restart says the same: %s', (_what, kept, what) => {
    setRows(kept as Record<string, string>);
    start();
    const said = change(what);
    expect(said).toEqual([what.alertMin ?? 10, what.takeoverMin ?? 30]);
    // A later version can have another default.
    start({ alertMin: 5, takeoverMin: 90 });
    expect(limits()).toEqual(said);
  });

  it('leaves alone what this hub does not know', () => {
    setRows({ quiet: '"22:00"', takeoverMin: '45' });
    start();
    change({ alertMin: 20 });
    expect(rows()).toEqual({
      quiet: '"22:00"',
      alertMin: '20',
      takeoverMin: '45',
    });
  });

  it.each([
    [{ alertMin: 30 }],
    [{ alertMin: 45 }],
    [{ takeoverMin: 10 }],
    [{ alertMin: 60, takeoverMin: 50 }],
  ])('that lets the limits cross is refused, and does nothing: %j', (what) => {
    const other = listen('two');
    expect(() => settings.change(what)).toThrow(
      expect.objectContaining({ code: 'INVALID_REQUEST' })
    );
    expect(rows()).toEqual({});
    expect(limits()).toEqual([10, 30]);
    expect(other.changes()).toEqual([]);
  });

  it('that cannot be written is told to nobody', () => {
    const other = listen('two');
    failAt('settings');
    expect(() => settings.change({ alertMin: 15 })).toThrow('not now');
    expect(other.changes()).toEqual([]);
    expect(limits()).toEqual([10, 30]);
    start();
    expect(limits()).toEqual([10, 30]);
  });
});

describe('a request that changes the settings', () => {
  const ok = (alertMin: number, takeoverMin: number) => ({
    status: 200,
    body: { hubId: HUB, alertMin, takeoverMin },
  });

  it('gets both limits, and every stream hears of it once, the sender too', async () => {
    const [one, two, cli] = ['one', 'two', 'cli'].map((who) => listen(who));
    expect(await send('one', { alertMin: 15 })).toEqual(ok(15, 30));
    for (const { changes } of [one, two, cli])
      expect(changes()).toEqual([[15, 30]]);
    // The same value again is no news.
    expect(await send('two', { alertMin: 15 })).toEqual(ok(15, 30));
    expect(await send('two', {})).toEqual(ok(15, 30));
    expect(one.changes()).toHaveLength(1);
  });

  it('is heard by a stream before it is answered', async () => {
    const heard: string[] = [];
    board.listen(() => void heard.push('changed'));
    await send('one', { alertMin: 15 }).then(() => heard.push('answered'));
    expect(heard).toEqual(['changed', 'answered']);
  });

  it('changes only what it names, and the last one wins', async () => {
    const other = listen('two');
    await send('one', { alertMin: 15 });
    expect(await send('two', { takeoverMin: 60 })).toEqual(ok(15, 60));
    expect(await send('two', { alertMin: 20 })).toEqual(ok(20, 60));
    expect(other.changes()).toEqual([
      [15, 30],
      [15, 60],
      [20, 60],
    ]);
  });

  it('is judged by the settings of its moment', async () => {
    expect(await send('one', { takeoverMin: 20 })).toEqual(ok(10, 20));
    const { status, body } = await send('two', { alertMin: 25 });
    expect({ status, code: body.code }).toEqual({
      status: 400,
      code: 'INVALID_REQUEST',
    });
    expect(body.message).toContain('below the takeover limit');
    expect(body.message).not.toMatch(/\d/);
    expect(limits()).toEqual([10, 20]);
  });

  it.each([
    { takeoverMin: 1441 },
    { alertMin: 0 },
    { quiet: 1 },
    { alertMin: null },
  ])('is refused before it runs, with its key free: %j', async (body) => {
    const key = randomUUID();
    expect(await send('one', body, key)).toMatchObject({
      status: 400,
      body: { code: 'INVALID_REQUEST' },
    });
    expect(await send('one', { alertMin: 15 }, key)).toEqual(ok(15, 30));
  });

  it('is refused for the command line, and nothing is left of it', async () => {
    expect(await send('cli', { alertMin: 15 })).toMatchObject({
      status: 403,
      body: { code: 'NOT_ALLOWED' },
    });
    expect(limits()).toEqual([10, 30]);
    for (const table of ['settings', 'audit', 'action_keys'])
      expect(store.db.prepare(`SELECT * FROM ${table}`).all()).toEqual([]);
  });

  it('that comes twice gets its first answer, and changes nothing the second time', async () => {
    const key = randomUUID();
    const first = await send('one', { alertMin: 15 }, key);
    await send('two', { alertMin: 20 });
    expect(await send('one', { alertMin: 15 }, key)).toEqual(first);
    expect(limits()).toEqual([20, 30]);
  });

  it('is in the audit with the names of what it changes, and with no value', async () => {
    await send('one', { takeoverMin: 47, alertMin: 13 });
    await send('two', { alertMin: 17 });
    const records = store.db.prepare('SELECT * FROM audit').all();
    expect(records).toMatchObject([
      {
        device_id: DEVICES.one.id,
        action: 'changeSettings',
        subject: 'alertMin takeoverMin',
        outcome: 'ok',
      },
      { device_id: DEVICES.two.id, subject: 'alertMin' },
    ]);
    for (const { subject, action, scopes } of records)
      expect(`${subject} ${action} ${scopes}`).not.toMatch(/\d/);
  });

  it('says that nothing was done when the store is held, and works later', async () => {
    const other = listen('two');
    const key = randomUUID();
    failAt('action_keys');
    const { status, body } = await send('one', { alertMin: 15 }, key);
    expect({ status, code: body.code }).toEqual({
      status: 500,
      code: 'INTERNAL',
    });
    expect(body.message).toContain('Nothing was done');
    expect(other.changes()).toEqual([]);
    store.db.exec('DROP TRIGGER fail');
    expect(await send('one', { alertMin: 15 }, key)).toEqual(ok(15, 30));
  });

  it('is a fault when the settings cannot be written, and nobody hears of it', async () => {
    const other = listen('two');
    failAt('settings');
    expect(await send('one', { alertMin: 15 })).toMatchObject({
      status: 500,
      body: { code: 'INTERNAL' },
    });
    expect(faults).toEqual(['changeSettings']);
    expect(other.changes()).toEqual([]);
    start();
    expect(limits()).toEqual([10, 30]);
  });
});

describe('the settings on the stream', () => {
  const without = (scope: Scope): Device => ({
    ...DEVICES.one,
    scopes: DEVICES.one.scopes.filter((one) => one !== scope),
  });

  it('are in the snapshot of a device that comes later', () => {
    change({ takeoverMin: 45 });
    expect(listen('two').got[1]).toMatchObject({
      type: 'snapshot',
      settings: { hubId: HUB, alertMin: 10, takeoverMin: 45 },
    });
  });

  it('are nothing for a device without status', () => {
    DEVICES.blind = without('status');
    const { got } = listen('blind');
    change({ alertMin: 15 });
    expect(got).toHaveLength(2);
    expect(got[1]).toMatchObject({ type: 'snapshot', settings: null });
  });

  it('are told to a client that comes back, change by change', () => {
    const before = listen('two');
    before.leave();
    const [, snapshot] = before.got;
    change({ alertMin: 15 });
    change({ alertMin: 20 });
    const { got, changes } = listen(
      'two',
      'cursor' in snapshot ? snapshot.cursor : null
    );
    expect(got[0]).toMatchObject({ type: 'start', resumed: true });
    expect(changes()).toEqual([
      [15, 30],
      [20, 30],
    ]);
  });
});
