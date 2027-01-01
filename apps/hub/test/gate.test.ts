import type { Device, Scope } from '@m-control/contracts';
import { describe, expect, it } from 'vitest';
import {
  type RouteScope,
  addressOf,
  decide,
  factsOf,
} from '../src/domain/gate';

/**
 * Who gets in, without Hono and without a port. The headers are written as they are sent, one
 * per line, so that two of one kind can be tried. The same over a real socket is in
 * server.int.test.ts.
 */

const PORT = 29641;
const HUB = `http://127.0.0.1:${PORT}`;
const CREDENTIAL = 'mctl_abc-DEF_123';
const HOST = `Host: 127.0.0.1:${PORT}`;
const BEARER = `Authorization: Bearer ${CREDENTIAL}`;

const device = (...scopes: Scope[]): Device => ({
  hubId: '3f0c1c52-7a5e-4a50-9d3a-5b1f0a7c9e11',
  id: '9b2d7f34-0c1e-4f7a-8a55-1f2e3d4c5b6a',
  place: 'this-machine',
  scopes,
});

function ask(
  lines: string[],
  {
    needs = 'public',
    has = ['status'],
    target = `${HUB}/api/x`,
    port = PORT,
  }: {
    needs?: RouteScope | 'no such route';
    has?: Scope[];
    target?: string;
    port?: number;
  } = {}
) {
  const headers = new Headers();
  for (const line of lines) {
    const colon = line.indexOf(':');
    headers.append(line.slice(0, colon), line.slice(colon + 1));
  }
  const verdict = decide(
    addressOf(port),
    factsOf(headers, target),
    needs === 'no such route' ? undefined : { scope: needs },
    (credential) => (credential === CREDENTIAL ? device(...has) : undefined)
  );
  return verdict.passed ? 'passed' : verdict.code;
}

describe('the address', () => {
  it.each([
    ['a name that leads here', ['Host: evil.test:29641']],
    ['localhost', [`Host: localhost:${PORT}`]],
    ['the other loopback', [`Host: [::1]:${PORT}`]],
    ['another port', ['Host: 127.0.0.1:29640']],
    ['no port', ['Host: 127.0.0.1']],
    ['no Host', []],
    ['an empty one', ['Host:']],
    ['two, the right one first', [HOST, 'Host: evil.test']],
    ['two, the right one last', ['Host: evil.test', HOST]],
    ['the right one twice', [HOST, HOST]],
    ['the right one twice in one line', [`${HOST}, 127.0.0.1:${PORT}`]],
    ['a name in front of it', [`Host: x@127.0.0.1:${PORT}`]],
  ])('is refused with %s', (_what, lines) => {
    expect(ask(lines)).toBe('NOT_ALLOWED');
    // Whatever else is right.
    expect(ask([...lines, BEARER], { needs: 'status' })).toBe('NOT_ALLOWED');
    expect(ask(lines, { needs: 'no such route' })).toBe('NOT_ALLOWED');
    expect(ask(lines, { needs: 'page' })).toBe('NOT_ALLOWED');
  });

  it.each([
    'http://evil.test/api/x',
    'http://localhost:29641/api/x',
    'http://127.0.0.1/api/x',
    'https://127.0.0.1:29641/api/x',
    'http://127.0.0.1:29641@evil.test/api/x',
    'http://x@127.0.0.1:29641/api/x',
    'http://:x@127.0.0.1:29641/api/x',
  ])('is refused when the first line asks %s', (target) => {
    expect(ask([HOST], { target })).toBe('NOT_ALLOWED');
    expect(ask([HOST], { target, needs: 'page' })).toBe('NOT_ALLOWED');
  });

  it('has no port when that is 80, as every client leaves it out', () => {
    const target = 'http://127.0.0.1/api/x';
    const lines = ['Host: 127.0.0.1', 'Origin: http://127.0.0.1'];
    expect(ask(lines, { port: 80, target })).toBe('passed');
  });
});

describe('a page', () => {
  it.each([
    ['of the hub', [`Origin: ${HUB}`, 'Sec-Fetch-Site: same-origin']],
    ['that the user opened', ['Sec-Fetch-Site: none']],
    ['of the hub, on a GET', ['Sec-Fetch-Site: same-origin']],
    ['of an old browser', [`Origin: ${HUB}`]],
    ['that is none, but a program', []],
  ])('%s passes', (_what, lines) => {
    expect(ask([HOST, ...lines])).toBe('passed');
  });

  it.each([
    ['of another site', ['Origin: https://evil.test']],
    ['on another port', ['Origin: http://127.0.0.1:4200']],
    ['under localhost', [`Origin: http://localhost:${PORT}`]],
    ['with https', [`Origin: https://127.0.0.1:${PORT}`]],
    ['with a slash more', [`Origin: ${HUB}/`]],
    ['without a name', ['Origin: null']],
    ['with an empty one', ['Origin:']],
    ['with two', [`Origin: ${HUB}`, 'Origin: https://evil.test']],
    ['with two, in the other order', ['Origin: x', `Origin: ${HUB}`]],
    ['with the right one twice', [`Origin: ${HUB}`, `Origin: ${HUB}`]],
    ['of another site, on a GET', ['Sec-Fetch-Site: cross-site']],
    ['on another port, on a GET', ['Sec-Fetch-Site: same-site']],
    ['that says it twice', ['Sec-Fetch-Site: none', 'Sec-Fetch-Site: none']],
    ['that says nothing', ['Sec-Fetch-Site:']],
    [
      'that has one of the two right',
      [`Origin: ${HUB}`, 'Sec-Fetch-Site: cross-site'],
    ],
  ])('%s is refused, also with a credential', (_what, lines) => {
    expect(ask([HOST, ...lines])).toBe('NOT_ALLOWED');
    const all = [HOST, ...lines, BEARER];
    expect(ask(all, { needs: 'status' })).toBe('NOT_ALLOWED');
    expect(ask(all, { needs: 'no such route' })).toBe('NOT_ALLOWED');
    // Only the page of the dashboard itself is reached from there: a link leads to it.
    expect(ask([HOST, ...lines], { needs: 'page' })).toBe('passed');
  });
});

describe('a credential', () => {
  it.each([
    ['none', []],
    ['one that nobody has', ['Authorization: Bearer mctl_other']],
    ['one with a letter more', [`${BEARER}x`]],
    ['no scheme', [`Authorization: ${CREDENTIAL}`]],
    ['another scheme', [`Authorization: Basic ${CREDENTIAL}`]],
    ['nothing after the scheme', ['Authorization: Bearer']],
    ['two in one line', [`${BEARER} ${CREDENTIAL}`]],
    ['a list of them', [`${BEARER}, Bearer ${CREDENTIAL}`]],
    ['two lines', [BEARER, 'Authorization: Bearer mctl_other']],
    ['two lines, the right one last', ['Authorization: Basic x', BEARER]],
    ['the right one twice', [BEARER, BEARER]],
    ['an empty line before it', ['Authorization:', BEARER]],
    ['an empty line after it', [BEARER, 'Authorization:']],
    ['one in a cookie', [`Cookie: Authorization=Bearer ${CREDENTIAL}`]],
    ['one for a proxy', [`Proxy-Authorization: Bearer ${CREDENTIAL}`]],
  ])('is not: %s', (_what, lines) => {
    expect(ask([HOST, ...lines], { needs: 'status' })).toBe('NOT_SIGNED_IN');
    // And nobody learns from it which routes exist.
    expect(ask([HOST, ...lines], { needs: 'no such route' })).toBe(
      'NOT_SIGNED_IN'
    );
    // A public route does not care, and the page neither.
    expect(ask([HOST, ...lines])).toBe('passed');
    expect(ask([HOST, ...lines], { needs: 'page' })).toBe('passed');
  });

  it('is not one in the address', () => {
    const target = `${HUB}/api/x?authorization=Bearer%20${CREDENTIAL}`;
    expect(ask([HOST], { needs: 'status', target })).toBe('NOT_SIGNED_IN');
  });

  it.each(['Bearer', 'bearer', 'BEARER'])('is read after %s', (scheme) => {
    const line = `Authorization: ${scheme} ${CREDENTIAL}`;
    expect(ask([HOST, line], { needs: 'status' })).toBe('passed');
  });

  it('opens what its device has the scope for, and no more', () => {
    const lines = [HOST, BEARER];
    expect(ask(lines, { needs: 'status' })).toBe('passed');
    expect(ask(lines, { needs: 'approve' })).toBe('NOT_ALLOWED');
    expect(ask(lines, { needs: 'status', has: [] })).toBe('NOT_ALLOWED');
    // No scope stands in for another one.
    const has: Scope[] = ['content', 'approve', 'control', 'admin', 'ingest'];
    expect(ask(lines, { needs: 'status', has })).toBe('NOT_ALLOWED');
  });

  it('makes a route that does not exist one that is not found', () => {
    expect(ask([HOST, BEARER], { needs: 'no such route' })).toBe('NOT_FOUND');
  });
});

// How B-115 can use it for a WebSocket: the request of Node, and the credential in a message.
describe('a connection that sends its credential later', () => {
  const open = (target: string, lines: string[]) => {
    const headers = new Headers();
    for (const line of lines) {
      const [name, value] = line.split(': ');
      headers.append(name, value);
    }
    const address = addressOf(PORT);
    const facts = factsOf(headers, new URL(target, address.origin).href);
    const find = (text: string) =>
      text === CREDENTIAL ? device('status') : undefined;
    return {
      /** The address and the page, and nothing else. */
      atFirst: decide(address, facts, { scope: 'public' }, find).passed,
      then: (credential: string, scope: Scope) => {
        const authorization = `Bearer ${credential}`;
        const all = { ...facts, authorization };
        const verdict = decide(address, all, { scope }, find);
        return verdict.passed ? 'passed' : verdict.code;
      },
    };
  };

  it('is looked at twice, by the same function', () => {
    const socket = open('/api/stream', [HOST, `Origin: ${HUB}`]);
    expect(socket.atFirst).toBe(true);
    expect(socket.then(CREDENTIAL, 'status')).toBe('passed');
    expect(socket.then(CREDENTIAL, 'content')).toBe('NOT_ALLOWED');
    expect(socket.then('mctl_other', 'status')).toBe('NOT_SIGNED_IN');
    expect(socket.then(`x, Bearer ${CREDENTIAL}`, 'status')).toBe(
      'NOT_SIGNED_IN'
    );
  });

  it.each([
    ['http://evil.test/api/stream', [HOST]],
    ['//evil.test/api/stream', [HOST]],
    ['/api/stream', [HOST, 'Host: evil.test']],
    ['/api/stream', [HOST, 'Origin: https://evil.test']],
  ])('is refused before that: %s %j', (target, lines) => {
    expect(open(target, lines).atFirst).toBe(false);
  });
});

describe('what a refusal says', () => {
  const MARK = 'MARKER';
  it.each([
    [`Host: ${MARK}`],
    [HOST, `Origin: ${MARK}`],
    [HOST, `Sec-Fetch-Site: ${MARK}`],
    [HOST, `Authorization: ${MARK}`],
  ])('is what was expected, and never what was sent', (...lines) => {
    const headers = new Headers();
    for (const line of lines) {
      const [name, value] = line.split(': ');
      headers.append(name, value);
    }
    const verdict = decide(
      addressOf(PORT),
      factsOf(headers, `${HUB}/${MARK}`),
      undefined,
      () => undefined
    );
    expect(verdict.passed).toBe(false);
    expect(JSON.stringify(verdict)).not.toContain(MARK);
  });
});

it('says who asks, and that a public route does not know', () => {
  const facts = factsOf(
    new Headers({ host: `127.0.0.1:${PORT}`, authorization: 'Bearer x' }),
    HUB
  );
  const me = device('status');
  const passed = (scope: RouteScope) =>
    decide(addressOf(PORT), facts, { scope }, () => me);
  expect(passed('status')).toEqual({ passed: true, device: me });
  expect(passed('public')).toEqual({ passed: true, device: null });
  expect(passed('page')).toEqual({ passed: true, device: null });
});
