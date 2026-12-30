import {
  ApiError,
  type Device,
  ROUTES,
  type Route,
  Scope,
} from '@m-control/contracts';
import { beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { type ApiOptions, createApi } from '../src/adapters/api';
import { health } from '../src/app/health';
import { Refused } from '../src/app/refused';
import { addressOf } from '../src/domain/gate';
import { TEST_HANDLERS, TEST_ROUTES } from './routes';

/** What every route has in common, with routes that only the tests have. */

const ID = '3f0c1c52-7a5e-4a50-9d3a-5b1f0a7c9e11';
const MARK = 'MARKER';
const JSON_TYPE = { 'content-type': 'application/json' };

const ADDRESS = addressOf(29641);
const CREDENTIAL = 'mctl_of-the-tests';
const BEARER = `Bearer ${CREDENTIAL}`;
/** The scopes of the one device that there is. */
let scopes: Scope[];

let faults: { route: string; name: string }[];
let api: ReturnType<typeof createApi>;

const onFault = (route: string, fault: unknown) =>
  void faults.push({ route, name: (fault as Error).name });
const find = (credential: string): Device | undefined =>
  credential === CREDENTIAL
    ? { hubId: ID, id: ID, place: 'this-machine', scopes }
    : undefined;

/** Each action runs: what a key does is in actions.test.ts. */
const options: ApiOptions = {
  find,
  onFault,
  actions: { run: (_device, _action, _body, act) => act() },
};

beforeEach(() => {
  faults = [];
  scopes = [...Scope.options];
  api = createApi(TEST_ROUTES, TEST_HANDLERS, options);
});

interface Asked {
  method?: string;
  body?: string | Uint8Array<ArrayBuffer>;
  /** On top of the right address and a credential. '' takes one away. */
  headers?: Record<string, string>;
}
/** Asks as a signed-in client does. */
const ask = (path: string, { headers, ...init }: Asked = {}, to = api) => {
  const all = new Headers({ host: ADDRESS.host, authorization: BEARER });
  for (const [name, value] of Object.entries(headers ?? {})) {
    if (value === '') all.delete(name);
    else all.set(name, value);
  }
  const request = new Request(ADDRESS.origin + path, { ...init, headers: all });
  return Promise.resolve(to.fetch(request, ADDRESS));
};
const post = (
  body: string | Uint8Array<ArrayBuffer> | undefined,
  headers: Record<string, string> = JSON_TYPE,
  path = '/api/test/echo'
) => ask(path, { method: 'POST', body, headers });
const good = JSON.stringify({ idempotencyKey: ID, text: 'x' });

/** The error of an answer. It has the form of the contract and none of what was sent. */
async function errorOf(answer: Response | Promise<Response>) {
  const response = await answer;
  const text = await response.text();
  const all = text + JSON.stringify([...response.headers]);
  expect(all).not.toContain(MARK);
  expect(response.headers.get('content-type')).toBe('application/json');
  return {
    status: response.status,
    ...z.strictObject(ApiError.shape).parse(JSON.parse(text)),
  };
}

const INVALID = { status: 400, code: 'INVALID_REQUEST' };

describe('health', () => {
  it('is served, and has two fields', async () => {
    const { health: route } = ROUTES;
    const real = createApi({ health: route }, { health }, options);
    const none = { authorization: '' };
    const answer = await ask('/api/health', { headers: none }, real);
    expect(answer.status).toBe(200);
    expect(await answer.json()).toEqual({
      status: 'ok',
      contractVersion: expect.any(Number),
    });
  });
});

describe('an answer', () => {
  it('has only the fields of its shape', async () => {
    const answer = await post(good);
    expect(answer.status).toBe(200);
    expect(await answer.json()).toEqual({ text: 'x' });
  });

  it('that does not fit its shape is a fault, without details', async () => {
    const error = await errorOf(ask('/api/test/wrong'));
    expect(error).toMatchObject({ status: 500, code: 'INTERNAL' });
    expect(faults).toEqual([{ route: 'wrong', name: 'ZodError' }]);
  });
});

describe('a fault of a route', () => {
  it('is reported with the route, and quotes nothing', async () => {
    const body = JSON.stringify({ idempotencyKey: ID, text: MARK });
    const error = await errorOf(post(body, JSON_TYPE, '/api/test/fault'));
    expect(error).toMatchObject({ status: 500, code: 'INTERNAL' });
    expect(faults).toEqual([{ route: 'fault', name: 'TypeError' }]);
  });
});

describe('the content type', () => {
  it.each([
    'application/json',
    'application/json; charset=utf-8',
    'application/json;charset=UTF-8',
    'APPLICATION/JSON',
    'application/json ; charset=utf-8',
  ])('%s is read', async (type) => {
    expect((await post(good, { 'content-type': type })).status).toBe(200);
  });

  // The first three are what a website may send without asking the hub first.
  it.each([
    'text/plain',
    'application/x-www-form-urlencoded',
    'multipart/form-data; boundary=x',
    'text/plain; application/json',
    'application/jsonp',
    'application/json-patch+json',
    'text/json',
    'application/problem+json',
    `${MARK}/x`,
  ])('%j is refused', async (type) => {
    const error = await errorOf(post(good, { 'content-type': type }));
    expect(error).toMatchObject(INVALID);
    expect(error.message).toContain('application/json');
  });

  it('is needed', async () => {
    // Bytes, because fetch gives a text a type of its own.
    const bytes = new TextEncoder().encode(good);
    expect(await errorOf(post(bytes, {}))).toMatchObject(INVALID);
  });
});

describe('a body', () => {
  it.each([
    ['is missing', undefined],
    ['is empty', ''],
    ['is no JSON', `{"${MARK}": ${MARK}`],
    ['is only a marker', MARK],
    ['is null', 'null'],
    ['is a list', `["${MARK}"]`],
    ['has a text in place of the object', `"${MARK}"`],
    ['has no key', JSON.stringify({ text: MARK })],
    ['has a wrong key', JSON.stringify({ idempotencyKey: MARK, text: 'x' })],
    [
      'has a wrong value deep inside',
      JSON.stringify({ idempotencyKey: ID, text: 'x', list: [{ n: MARK }] }),
    ],
    [
      'has a field that is not known',
      JSON.stringify({ idempotencyKey: ID, text: 'x', [MARK]: 1 }),
    ],
    [
      'has __proto__ as a field',
      `{"idempotencyKey":"${ID}","text":"x","__proto__":{"${MARK}":1}}`,
    ],
  ])(
    'that %s is refused, and nothing of it comes back',
    async (_what, body) => {
      expect(await errorOf(post(body))).toMatchObject(INVALID);
      expect(faults).toEqual([]);
    }
  );

  it('gets the place of a known field, and what was expected', async () => {
    const body = { idempotencyKey: ID, text: 5, list: [{ n: 'x' }] };
    const { message } = await errorOf(post(JSON.stringify(body)));
    expect(message).toContain('text has to be there, as string');
    expect(message).toContain('list.0.n has to be there, as number');
  });

  it('says that there is an unknown field, and not which', async () => {
    const body = { idempotencyKey: ID, text: 'x', [MARK]: 1 };
    const { message } = await errorOf(post(JSON.stringify(body)));
    expect(message).toContain('a field that this route does not know');
  });

  it('gets a short answer, however much is wrong with it', async () => {
    const list = Array.from({ length: 5000 }, () => ({}));
    const body = JSON.stringify({ idempotencyKey: ID, text: 'x', list });
    const { message } = await errorOf(post(body));
    expect(message.length).toBeLessThan(500);
  });

  it('can have 64 kB, and not a byte more', async () => {
    // Spaces count too, and nothing of them comes back.
    const sized = (size: number) => good.padEnd(size);
    expect((await post(sized(65536))).status).toBe(200);
    const error = await errorOf(post(sized(65537)));
    expect(error).toMatchObject(INVALID);
    expect(error.message).toContain('64 kB');
  });
});

describe('what no route has', () => {
  it.each([
    ['another path', 'GET', `/api/${MARK}`],
    ['a query', 'GET', `/api/nothing?${MARK}=${MARK}`],
    ['another method', 'PUT', '/api/test/echo'],
    ['GET on a POST', 'GET', `/api/test/echo?${MARK}`],
    ['OPTIONS, as a browser asks', 'OPTIONS', '/api/test/echo'],
    ['a slash at the end', 'GET', '/api/test/wrong/'],
    ['a file that no page has', 'GET', '/index.html'],
    ['a path that cannot be decoded', 'GET', `/api/%zz${MARK}`],
  ])('is not found: %s', async (_what, method, path) => {
    const headers = { [`x-${MARK}`]: MARK };
    const error = await errorOf(ask(path, { method, headers }));
    expect(error).toMatchObject({ status: 404, code: 'NOT_FOUND' });
    // Who is not signed in does not learn that it is not there.
    const nobody = { ...headers, authorization: '' };
    const { status } = await errorOf(ask(path, { method, headers: nobody }));
    expect(status).toBe(401);
    expect(faults).toEqual([]);
  });
});

describe('a route with a scope', () => {
  const ROUTES_WITH_ONE = Object.values<Route>(TEST_ROUTES).filter(
    (route) => route.scope !== 'public'
  );
  const send = ({ method, path }: Route, headers = {}) =>
    ask(path, {
      method,
      headers: { ...JSON_TYPE, ...headers },
      ...(method === 'POST' && { body: good }),
    });

  it.each(ROUTES_WITH_ONE.map((route) => [route.path, route] as const))(
    '%s is only for a device that has it',
    async (_path, route) => {
      const nobody = await send(route, { authorization: '' });
      expect(nobody.headers.get('www-authenticate')).toBe('Bearer');
      expect(await errorOf(nobody)).toMatchObject({
        status: 401,
        code: 'NOT_SIGNED_IN',
      });
      scopes = Scope.options.filter((scope) => scope !== route.scope);
      expect(await errorOf(send(route))).toMatchObject({
        status: 403,
        code: 'NOT_ALLOWED',
      });
      expect(faults).toEqual([]);
      scopes = [route.scope as Scope];
      expect([200, 400, 500]).toContain((await send(route)).status);
    }
  );

  it('is found under every spelling of its path that the hub takes', async () => {
    // Hono decodes a path. The gate has to look at the same route as it does.
    const path = '/api/test/%61pprove';
    const body = JSON.stringify({ idempotencyKey: ID });
    const headers = JSON_TYPE;
    scopes = ['status'];
    const without = ask(path, { method: 'POST', body, headers });
    expect((await errorOf(without)).status).toBe(403);
    scopes = ['approve'];
    const allowed = await ask(path, { method: 'POST', body, headers });
    expect(allowed.status).toBe(200);
  });

  it('is refused for HEAD as for GET', async () => {
    scopes = [];
    const { path } = TEST_ROUTES.wrong;
    const answer = await ask(path, { method: 'HEAD' });
    expect(answer.status).toBe(403);
    expect(await answer.text()).toBe('');
  });
});

describe('what the gate refuses', () => {
  const WRONG: Record<string, string>[] = [
    { host: 'evil.test' },
    { origin: 'https://evil.test' },
    { 'sec-fetch-site': 'cross-site' },
  ];

  it.each(WRONG)('%j is refused on every route', async (headers) => {
    for (const path of ['/api/test/slow', '/api/test/wrong', '/api/none']) {
      const error = await errorOf(ask(path, { headers }));
      expect(error).toMatchObject({ status: 403, code: 'NOT_ALLOWED' });
    }
  });

  it('is what a page of another origin asks first, too', async () => {
    const answer = await ask('/api/test/echo', {
      method: 'OPTIONS',
      headers: {
        authorization: '',
        origin: 'https://evil.test',
        'access-control-request-method': 'POST',
        'access-control-request-headers': 'authorization',
      },
    });
    expect(answer.status).toBe(403);
  });

  it('never gets a header that lets another origin in', async () => {
    const answers = [
      await post(good),
      await ask('/api/none'),
      await ask('/api/test/wrong', { headers: { authorization: '' } }),
      ...(await Promise.all(WRONG.map((headers) => ask('/', { headers })))),
    ];
    for (const { headers } of answers) {
      const names = [...headers.keys()];
      expect(names.filter((n) => n.startsWith('access-control'))).toEqual([]);
      expect(names).not.toContain('set-cookie');
    }
  });

  it('is everything while nobody knows the address of the hub', async () => {
    const request = new Request(`${ADDRESS.origin}/api/test/slow`, {
      headers: { host: ADDRESS.host },
    });
    const error = await errorOf(api.fetch(request, {} as typeof ADDRESS));
    expect(error).toMatchObject({ status: 403, code: 'NOT_ALLOWED' });
  });
});

describe('a use case that says no', () => {
  it('gives its code and its message, and is no fault', async () => {
    const no = () => {
      throw new Refused('NOT_SIGNED_IN', 'Get a new code.');
    };
    const strict = createApi(
      { wrong: TEST_ROUTES.wrong },
      { wrong: no },
      options
    );
    const answer = await ask('/api/test/wrong', {}, strict);
    expect(answer.headers.get('www-authenticate')).toBe('Bearer');
    expect(await errorOf(answer)).toEqual({
      status: 401,
      code: 'NOT_SIGNED_IN',
      message: 'Get a new code.',
    });
    expect(faults).toEqual([]);
  });
});

describe('two routes for one request', () => {
  const GET = {
    method: 'GET',
    response: z.object({ ran: z.string() }),
  } as const;
  const two = (first: [string, Route['scope']], last: typeof first) =>
    createApi(
      {
        first: { ...GET, path: first[0] as Route['path'], scope: first[1] },
        last: { ...GET, path: last[0] as Route['path'], scope: last[1] },
      },
      { first: () => ({ ran: 'first' }), last: () => ({ ran: 'last' }) },
      options
    );

  it('keep the hub from starting when they are the same, by both names', () => {
    const start = () =>
      two(['/api/test/x', 'admin'], ['/api/test/x', 'public']);
    expect(start).toThrow(/first.*last|last.*first/);
  });

  // The text is not the same, but the request is. Whichever Hono runs, that one is checked.
  it.each([
    ['/api/test/:name', '/api/test/x'],
    ['/api/test/x', '/api/test/:name'],
    ['/api/test/*', '/api/test/x'],
    ['/api/*', '/api/test/:name'],
    ['/api/test/:a', '/api/test/:b'],
    ['/api/test/:a?', '/api/test/x'],
  ])('are checked as the one that runs: %s and %s', async (first, last) => {
    for (const scopesOf of [
      ['admin', 'public'],
      ['public', 'admin'],
    ] as const) {
      const both = two([first, scopesOf[0]], [last, scopesOf[1]]);
      const signedIn = await ask('/api/test/x', {}, both);
      const { ran } = (await signedIn.json()) as { ran: 'first' | 'last' };
      const needs = scopesOf[ran === 'first' ? 0 : 1];
      for (const method of ['GET', 'HEAD']) {
        const headers = { authorization: '' };
        const { status } = await ask('/api/test/x', { method, headers }, both);
        expect(status, `${method}: ${ran} ran, which needs ${needs}`).toBe(
          needs === 'public' ? 200 : 401
        );
      }
    }
  });

  it('are none when a slash at the end makes the difference', async () => {
    const both = two(['/api/test/x', 'admin'], ['/api/test/x/', 'public']);
    const nobody = { headers: { authorization: '' } };
    expect((await ask('/api/test/x', nobody, both)).status).toBe(401);
    expect((await ask('/api/test/x/', nobody, both)).status).toBe(200);
  });
});

describe('a route without a scope of the contract', () => {
  it.each([undefined, null, '', 'everybody', 'PUBLIC', ['status']])(
    'keeps the hub from starting: %j',
    (scope) => {
      const secret = { ...TEST_ROUTES.slow, scope } as unknown as Route;
      const start = () =>
        createApi({ secret }, { secret: () => ({}) }, options);
      expect(start).toThrow(/route secret/);
    }
  );
});
