import { randomUUID } from 'crypto';
import { Action, type Device, type Route, Scope } from '@m-control/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createApi } from '../src/adapters/api';
import { secrets } from '../src/adapters/secrets';
import { type MemoryStore, openMemoryStore } from '../src/adapters/store';
import { Actions } from '../src/app/actions';
import { Refused } from '../src/app/refused';
import { cleanEveryHour } from '../src/cleaning';
import { addressOf } from '../src/domain/gate';
import { HUB, idOf } from './entities';

/** An action that is sent again: through the real API and the real SQL, with a store in memory. */

const ADDRESS = addressOf(29641);
const HOUR = 60 * 60 * 1000;
const START = new Date('2026-12-29T10:00:00Z');

const ROUTES = {
  act: {
    method: 'POST',
    path: '/api/test/act',
    scope: 'control',
    body: Action.extend({
      text: z.string(),
      deep: z.object({ a: z.number(), b: z.array(z.number()) }).optional(),
    }),
    response: z.object({ run: z.number(), text: z.string().optional() }),
  },
  other: {
    method: 'POST',
    path: '/api/test/other',
    scope: 'control',
    body: Action.extend({ text: z.string() }),
    response: z.object({ run: z.number() }),
  },
  bare: {
    method: 'POST',
    path: '/api/test/bare',
    scope: 'control',
    body: Action,
    response: z.object({}),
  },
  open: {
    method: 'POST',
    path: '/api/test/open',
    scope: 'public',
    body: z.object({}),
    response: z.object({}),
  },
  read: {
    method: 'GET',
    path: '/api/test/read',
    scope: 'control',
    response: z.object({}),
  },
} as const satisfies Record<string, Route>;

let store: MemoryStore & {
  rows(table: string): Record<string, unknown>[];
  /** Every write to that table fails from now on, as when another program holds the store. */
  failAt(table: string | null): void;
};
let faults: string[];
let runs: number;
/** What the action does after it was counted. */
let work: () => unknown;
let api: ReturnType<typeof createApi>;
let scopes: Scope[];

/** A hub that starts over the same store. */
function start(): void {
  const onFault = (what: string) => void faults.push(what);
  const act = async () => {
    const run = ++runs;
    return { run, ...((await work()) as object | undefined) };
  };
  api = createApi(
    ROUTES,
    {
      act,
      other: act,
      bare: () => ({}),
      open: () => ({}),
      read: () => ({}),
    },
    {
      // The credential of a device is its number.
      find: (text): Device => ({
        hubId: HUB,
        id: idOf(Number(text)),
        place: 'this-machine',
        scopes,
      }),
      onFault,
      actions: new Actions({
        log: store.actions,
        digest: secrets.digest,
        clientOf: () => 'browser',
        onNotSaved: (action) => onFault(`${action} was not saved`),
      }),
    }
  );
}

beforeEach(() => {
  const memory = openMemoryStore();
  store = {
    ...memory,
    rows: (table) => memory.db.prepare(`SELECT * FROM ${table}`).all(),
    failAt(table) {
      for (const what of ['INSERT', 'UPDATE'])
        memory.db.exec(
          table === null
            ? `DROP TRIGGER fail_${what}`
            : `CREATE TEMP TRIGGER fail_${what} BEFORE ${what} ON ${table}
               BEGIN SELECT RAISE(ABORT, 'not now'); END`
        );
    },
  };
  faults = [];
  runs = 0;
  work = () => undefined;
  scopes = ['control'];
  start();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  if (store.db.isOpen) store.close();
});

const send = async (
  body: object | string,
  { path = '/api/test/act', device = 1, method = 'POST' } = {}
) => {
  const request = new Request(ADDRESS.origin + path, {
    method,
    headers: {
      host: ADDRESS.host,
      authorization: `Bearer ${device}`,
      'content-type': 'application/json',
    },
    ...(method === 'POST' && {
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  });
  const answer = await api.fetch(request, ADDRESS);
  const content = (await answer.json()) as { message?: string };
  return { status: answer.status, body: content };
};
const newBody = (text = 'x') => ({ idempotencyKey: randomUUID(), text });
const audit = () =>
  store.rows('audit').map(({ device_id, action, key, outcome }) => ({
    device: Number(String(device_id).slice(-12)),
    action,
    key,
    outcome,
  }));

const REUSED = { status: 409, body: { code: 'IDEMPOTENCY_KEY_REUSED' } };
const UNKNOWN = { status: 409, body: { code: 'OUTCOME_UNKNOWN' } };
const MAY_BE_DONE = /may have been done.*same request again is safe/;
const INTERNAL = { status: 500, body: { code: 'INTERNAL' } };

describe('an action that is sent again', () => {
  it('gets the first answer, and runs once, also with the next hub', async () => {
    const body = newBody();
    const first = await send(body);
    expect(first).toEqual({ status: 200, body: { run: 1 } });
    expect(await send(body)).toEqual(first);
    start();
    expect(await send(body)).toEqual(first);
    expect(runs).toBe(1);
    expect(audit()).toEqual([
      { device: 1, action: 'act', key: body.idempotencyKey, outcome: 'ok' },
    ]);
  });

  it('waits for the first one while that runs', async () => {
    let finish = () => {};
    work = () => new Promise<void>((resolve) => (finish = resolve));
    const body = newBody();
    const both = [send(body), send(body), send(body)];
    await vi.waitFor(() => expect(runs).toBe(1));
    let answered = 0;
    for (const one of both) void one.then(() => (answered += 1));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(answered).toBe(0);
    expect(audit()).toMatchObject([{ outcome: null }]);
    // Another request does not wait for it, and one with its key is refused at once.
    expect(await send({ ...body, text: 'y' })).toMatchObject(REUSED);
    finish();
    for (const one of both)
      expect(await one).toEqual({ status: 200, body: { run: 1 } });
    expect(runs).toBe(1);
    expect(audit()).toMatchObject([{ outcome: 'ok' }]);
  });

  it('is the same one when only the order of its fields differs', async () => {
    const key = randomUUID();
    const one = `{"idempotencyKey":"${key}","text":"x","deep":{"a":1,"b":[1,2]}}`;
    const two = ` {"deep":{"b":[1,2],"a":1.0},"text":"\\u0078","idempotencyKey":"${key}"}`;
    const first = await send(one);
    expect(await send(two)).toEqual(first);
    const other = two.replace('[1,2]', '[2,1]');
    expect(await send(other)).toMatchObject(REUSED);
    expect(runs).toBe(1);
  });

  it.each<[string, () => never, object, string, string[]]>([
    [
      'says no',
      () => {
        throw new Refused('NOT_FOUND', 'There is no such session.');
      },
      {
        status: 404,
        body: { code: 'NOT_FOUND', message: 'There is no such session.' },
      },
      'NOT_FOUND',
      [],
    ],
    [
      'throws',
      () => {
        throw new TypeError('MARKER');
      },
      INTERNAL,
      'INTERNAL',
      ['act'],
    ],
  ])(
    'gets the same error when it %s, and does not run again',
    async (_what, fail, error, outcome, found) => {
      work = fail;
      const body = newBody();
      const first = await send(body);
      expect(first).toMatchObject(error);
      expect(JSON.stringify(first)).not.toContain('MARKER');
      // Whoever reads this could try again with a new key.
      if (outcome === 'INTERNAL')
        expect(first.body.message).toMatch(MAY_BE_DONE);
      work = () => undefined;
      expect(await send(body)).toEqual(first);
      start();
      expect(await send(body)).toEqual(first);
      expect(runs).toBe(1);
      // A fault is told once.
      expect(faults).toEqual(found);
      expect(audit()).toMatchObject([{ outcome }]);
    }
  );

  it('gets the same fault when its answer is not what the contract says, or huge', async () => {
    for (const answer of [{ run: 'x' }, { text: 'x'.repeat(100_000) }]) {
      work = () => answer;
      const body = newBody();
      const first = await send(body);
      expect(first).toMatchObject(INTERNAL);
      expect(first.body.message).toMatch(MAY_BE_DONE);
      expect(await send(body)).toEqual(first);
    }
    expect(runs).toBe(2);
    expect(faults).toEqual(['act', 'act']);
    // Nothing of that size is kept.
    expect(JSON.stringify(store.rows('action_keys')).length).toBeLessThan(2000);
  });
});

describe('a key', () => {
  it('is refused with another body or for another action, and nothing runs', async () => {
    const body = newBody();
    const first = await send(body);
    expect(await send({ ...body, text: 'y' })).toMatchObject(REUSED);
    expect(await send(body, { path: '/api/test/other' })).toMatchObject(REUSED);
    start();
    expect(await send({ ...body, text: 'y' })).toMatchObject(REUSED);
    expect(runs).toBe(1);
    expect(audit()).toHaveLength(1);
    // The first request can still be repeated.
    expect(await send(body)).toEqual(first);
  });

  it('belongs to one device', async () => {
    const body = newBody();
    expect((await send(body)).body).toEqual({ run: 1 });
    expect((await send(body, { device: 2 })).body).toEqual({ run: 2 });
    expect((await send(body)).body).toEqual({ run: 1 });
    expect(audit()).toMatchObject([{ device: 1 }, { device: 2 }]);
  });

  it('belongs to one device also while its action runs', async () => {
    const finish: (() => void)[] = [];
    work = () => new Promise<void>((resolve) => finish.push(resolve));
    const body = newBody();
    const one = send(body);
    const two = send(body, { device: 2 });
    await vi.waitFor(() => expect(finish).toHaveLength(2));
    for (const end of finish) end();
    expect([(await one).body, (await two).body]).toEqual([
      { run: 1 },
      { run: 2 },
    ]);
  });

  it('is written together with the record, or neither of them', async () => {
    const body = newBody();
    store.failAt('audit');
    expect(await send(body)).toMatchObject(INTERNAL);
    expect(runs).toBe(0);
    expect(store.rows('action_keys')).toEqual([]);
    store.failAt(null);
    // The same for the answer and the outcome.
    work = () => store.failAt('audit');
    await send(body);
    expect(store.rows('action_keys')).toMatchObject([{ answer: null }]);
  });

  it('is not used up by a request that was refused before it ran', async () => {
    const body = newBody();
    expect((await send({ ...body, text: 5 })).status).toBe(400);
    scopes = ['status'];
    expect((await send(body)).status).toBe(403);
    scopes = ['control'];
    expect(store.rows('action_keys')).toEqual([]);
    expect(audit()).toEqual([]);
    expect(await send(body)).toEqual({ status: 200, body: { run: 1 } });
  });

  it('is not used up when it cannot be written, and nothing runs', async () => {
    const body = newBody();
    store.failAt('action_keys');
    const { status, body: error } = await send(body);
    expect({ status, body: error }).toMatchObject(INTERNAL);
    expect(error.message).toContain('Nothing was done');
    expect(error.message).toContain('same idempotencyKey');
    expect(runs).toBe(0);
    expect(faults).toEqual(['act']);
    // Not one without the other.
    expect(audit()).toEqual([]);
    store.failAt(null);
    expect(await send(body)).toEqual({ status: 200, body: { run: 1 } });
    expect(audit()).toHaveLength(1);
  });

  it('is good for this hub also when the answer cannot be written', async () => {
    const body = newBody();
    work = () => store.failAt('action_keys');
    const first = await send(body);
    expect(first).toEqual({ status: 200, body: { run: 1 } });
    expect(faults).toEqual(['act was not saved']);
    expect(audit()).toMatchObject([{ outcome: null }]);
    store.failAt(null);
    expect(await send(body)).toEqual(first);
    start();
    expect(await send(body)).toMatchObject(UNKNOWN);
    expect(runs).toBe(1);
  });

  it('is known for 24 hours at least, and for 25 at most', async () => {
    vi.useFakeTimers({ now: START, toFake: ['Date', 'setInterval'] });
    cleanEveryHour((now) => store.clean(now));
    vi.advanceTimersByTime(HOUR / 2);
    const body = newBody();
    const first = await send(body);
    vi.advanceTimersByTime(24 * HOUR - 1);
    expect(await send(body)).toEqual(first);
    vi.advanceTimersByTime(HOUR);
    expect(store.rows('action_keys')).toEqual([]);
    expect((await send(body)).body).toEqual({ run: 2 });
    // The record of both stays.
    expect(audit()).toHaveLength(2);
  });

  it('of an action that runs for longer than that still waits for it', async () => {
    vi.useFakeTimers({ now: START, toFake: ['Date', 'setInterval'] });
    cleanEveryHour((now) => store.clean(now));
    let finish = () => {};
    work = () => new Promise<void>((resolve) => (finish = resolve));
    const body = newBody();
    const first = send(body);
    await vi.waitFor(() => expect(runs).toBe(1));
    vi.advanceTimersByTime(30 * HOUR);
    const again = send(body);
    await new Promise((resolve) => setTimeout(resolve, 20));
    finish();
    expect(await again).toEqual(await first);
    // And its answer is known afterwards, to this hub and to the next one.
    expect(await send(body)).toEqual(await first);
    start();
    expect(await send(body)).toEqual(await first);
    expect(runs).toBe(1);
    expect(audit()).toMatchObject([{ outcome: 'ok' }]);
  });

  it('that is gone when its action ends is a fault, and the answer is known all the same', async () => {
    const body = newBody();
    work = () => store.db.exec('DELETE FROM action_keys');
    const first = await send(body);
    expect(first).toEqual({ status: 200, body: { run: 1 } });
    expect(faults).toEqual(['act was not saved']);
    expect(await send(body)).toEqual(first);
    expect(runs).toBe(1);
  });
});

describe('an action that did not finish before the hub ended', () => {
  it('has an unknown outcome from then on, and never runs again', async () => {
    work = () => new Promise(() => undefined);
    const body = newBody();
    void send(body);
    await vi.waitFor(() => expect(runs).toBe(1));
    work = () => undefined;
    start();
    expect(await send({ ...body, text: 'y' })).toMatchObject(REUSED);
    const answer = await send(body);
    expect(answer).toMatchObject(UNKNOWN);
    expect(await send(body)).toEqual(answer);
    start();
    expect(await send(body)).toEqual(answer);
    expect(runs).toBe(1);
    // Nobody knows more than before.
    expect(audit()).toMatchObject([{ outcome: null }]);
  });
});

describe('an unknown outcome that cannot be written', () => {
  it('is said all the same, and nobody hears that nothing was done', async () => {
    work = () => new Promise(() => undefined);
    const body = newBody();
    void send(body);
    await vi.waitFor(() => expect(runs).toBe(1));
    start();
    store.failAt('action_keys');
    expect(await send(body)).toMatchObject(UNKNOWN);
    expect(faults).toEqual(['act was not saved']);
    expect(runs).toBe(1);
  });
});

describe('what is no action', () => {
  it('never comes to the store', async () => {
    store.close();
    expect((await send({}, { path: '/api/test/open' })).status).toBe(200);
    const read = { path: '/api/test/read', method: 'GET' };
    expect((await send({}, read)).status).toBe(200);
    expect(faults).toEqual([]);
  });
});

describe('what is kept of an action', () => {
  it('has nothing of its body', async () => {
    await send(newBody('MARKER'));
    const all = [...store.rows('audit'), ...store.rows('action_keys')];
    expect(all).toHaveLength(2);
    expect(JSON.stringify(all)).not.toContain('MARKER');
    expect(store.rows('audit')).toMatchObject([
      {
        kind: 'action',
        client: 'browser',
        place: 'this-machine',
        scopes: 'control',
      },
    ]);
  });
});

describe('what an action was about', () => {
  const subjects = () => store.rows('audit').map(({ subject }) => subject);

  it('is the names of what the request has, as its schema has them', async () => {
    const [one, two] = [randomUUID(), randomUUID()];
    await send(`{"text":"MARKER","idempotencyKey":"${one}"}`);
    await send(
      `{"deep":{"b":[1],"a":2},"idempotencyKey":"${two}","text":"MARKER"}`
    );
    expect(subjects()).toEqual(['text', 'text deep']);
  });

  it('is there before the action has ended', async () => {
    work = () => new Promise(() => undefined);
    void send(newBody());
    await vi.waitFor(() => expect(runs).toBe(1));
    expect(store.rows('audit')).toMatchObject([
      { subject: 'text', outcome: null },
    ]);
  });

  it('is nothing for a request with nothing but its key', async () => {
    await send({ idempotencyKey: randomUUID() }, { path: '/api/test/bare' });
    expect(subjects()).toEqual(['']);
  });
});

describe('an action without a key', () => {
  it.each([
    ['none', z.object({ text: z.string() })],
    ['one that can be left out', Action.partial()],
    ['one that is any text', Action.extend({ idempotencyKey: z.string() })],
  ])('keeps the hub from starting: %s', (_what, body) => {
    const forgotten = { ...ROUTES.other, body } as const;
    expect(() =>
      createApi(
        { forgotten },
        { forgotten: () => ({}) },
        {
          find: () => undefined,
          onFault: () => undefined,
          actions: null as never,
        }
      )
    ).toThrow(/route forgotten.*Action/);
  });
});
