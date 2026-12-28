import { ApiError, ROUTES, type Route } from '@m-control/contracts';
import { beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createApi } from '../src/adapters/api';
import { health } from '../src/app/health';
import { TEST_HANDLERS, TEST_ROUTES } from './routes';

/** What every route has in common, with routes that only the tests have. */

const ID = '3f0c1c52-7a5e-4a50-9d3a-5b1f0a7c9e11';
const MARK = 'MARKER';
const JSON_TYPE = { 'content-type': 'application/json' };

let faults: { route: string; name: string }[];
let api: ReturnType<typeof createApi>;

beforeEach(() => {
  faults = [];
  api = createApi(TEST_ROUTES, TEST_HANDLERS, (route, fault) =>
    faults.push({ route, name: (fault as Error).name })
  );
});

const post = (
  body: string | Uint8Array<ArrayBuffer> | undefined,
  headers: Record<string, string> = JSON_TYPE,
  path = '/api/test/echo'
) => api.request(path, { method: 'POST', body, headers });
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
    const real = createApi(ROUTES, { health }, () => undefined);
    const answer = await real.request('/api/health');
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
    const error = await errorOf(api.request('/api/test/wrong'));
    expect(error).toMatchObject({ status: 500, code: 'INTERNAL' });
    expect(faults).toEqual([{ route: 'wrong', name: 'ZodError' }]);
  });
});

describe('a fault of a route', () => {
  it('is reported with the route, and quotes nothing', async () => {
    const body = JSON.stringify({ text: MARK });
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
    '',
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
    const empty = JSON.stringify({ idempotencyKey: ID, text: '' }).length;
    const sized = (size: number) =>
      JSON.stringify({ idempotencyKey: ID, text: 'x'.repeat(size - empty) });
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
    ['the root', 'GET', '/'],
    ['a path that cannot be decoded', 'GET', `/api/%zz${MARK}`],
  ])('is not found: %s', async (_what, method, path) => {
    const headers = { [`x-${MARK}`]: MARK, origin: `https://${MARK}.test` };
    const error = await errorOf(api.request(path, { method, headers }));
    expect(error).toMatchObject({ status: 404, code: 'NOT_FOUND' });
    expect(faults).toEqual([]);
  });
});

describe('a route that is not public', () => {
  it('keeps the hub from starting', () => {
    const secret: Route = { ...TEST_ROUTES.slow, scope: 'status' };
    expect(() =>
      createApi({ secret }, { secret: () => ({}) }, () => undefined)
    ).toThrow(/route secret needs the scope "status".*B-114/);
  });
});
