import { spawn } from 'child_process';
import * as fs from 'fs';
import * as net from 'net';
import * as os from 'os';
import * as path from 'path';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from 'vitest';
import { hubLogFile } from '@m-control/core';
import { ROUTES } from '@m-control/contracts';
import { openDevicesFile } from '../src/adapters/devices-file';
import { describeFault, openLog } from '../src/adapters/log';
import { readPage } from '../src/adapters/page';
import { secrets } from '../src/adapters/secrets';
import { openMemoryStore } from '../src/adapters/store';
import { type RunningServer, startServer } from '../src/adapters/server';
import { Board } from '../src/app/board';
import { type DeviceList, Devices } from '../src/app/devices';
import { health } from '../src/app/health';
import { compose } from '../src/compose';
import { writePage } from './page-folder';
import { TEST_HANDLERS, TEST_ROUTES } from './routes';

/** The API over a real port, as a client sends to it that does not keep to any rule. */

const ID = '3f0c1c52-7a5e-4a50-9d3a-5b1f0a7c9e11';
const MARK = 'MARKER';

let state: string;
let server: RunningServer;
let devices: Devices;
/** A browser that is signed in, with every scope but `ingest`. */
let credential: string;
let save: (list: DeviceList) => Promise<void>;
/** `127.0.0.1:<port>` */
let own: string;

beforeEach(async () => {
  state = fs.mkdtempSync(path.join(os.tmpdir(), 'hub server-'));
  const log = openLog(state);
  log.write('info', 'started');
  const file = await openDevicesFile(state);
  save = file.save;
  devices = await Devices.open({
    list: file.list,
    save: (list) => save(list),
    secrets,
    now: Date.now,
    onSignIn: ({ id }) => log.write('info', 'signed-in', { device: id }),
    onNotSaved: (err) => {
      throw err;
    },
  });
  ({ credential } = await devices.signIn(devices.newCode()));
  // The hub goes on without its version folder.
  writePage(state);
  const page = readPage({ root: state, version: '1.2.3' });
  fs.rmSync(path.join(state, 'apps'), { recursive: true, maxRetries: 5 });
  const { api, streams } = compose({
    onRemoved: () => undefined,
    board: new Board(),
    devices,
    startedAt: '2026-12-30T08:00:00.000Z',
    isDemo: false,
    notices: [],
    actionLog: openMemoryStore().actions,
    onActionNotSaved: (route, fault) => {
      throw new Error(`${route}: ${fault}`);
    },
    routes: { ...ROUTES, ...TEST_ROUTES },
    handlers: {
      health,
      signIn: ({ code }) => devices.signIn(code),
      ...TEST_HANDLERS,
    },
    onFault: (route, fault) =>
      log.write('error', 'request-failed', { route, ...describeFault(fault) }),
    onNotResumed: () => undefined,
    page,
  });
  server = await startServer(api, 0, streams);
  own = `127.0.0.1:${server.port}`;
});

afterEach(async () => {
  await server.stop(100);
  fs.rmSync(state, { recursive: true, force: true, maxRetries: 5 });
});

/** Sends the parts one after the other, and gives all that comes back until the end. */
function send(...parts: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const socket = net.connect(server.port, '127.0.0.1');
    const timer = setTimeout(() => {
      socket.destroy();
      reject(new Error(`not answered in 10 s: ${parts[0].slice(0, 80)}`));
    }, 10_000);
    let received = '';
    socket.on('connect', async () => {
      for (const part of parts) {
        socket.write(part);
        await new Promise((next) => setTimeout(next, 5));
      }
    });
    socket.on('data', (chunk) => (received += chunk));
    // The server may hang up on a body that is too large while it is still sent.
    socket.on('error', () => undefined);
    socket.on('close', () => {
      clearTimeout(timer);
      resolve(received);
    });
  });
}

/** As it is sent, with nothing that the test does not say. */
const raw = (line: string, headers: string[], body = '') =>
  [line, 'Connection: close', ...headers, '', body].join('\r\n');
/** With what every client has to send. */
const request = (line: string, headers: string[], body = '') =>
  raw(line, [`Host: ${own}`, ...headers], body);
const signedIn = () => `Authorization: Bearer ${credential}`;
const statusOf = async (text: string) =>
  Number(/^HTTP\/1\.1 (\d+) /.exec(await send(text))?.[1]);
const chunk = (text: string) =>
  `${Buffer.byteLength(text).toString(16)}\r\n${text}\r\n`;
const JSON_TYPE = 'Content-Type: application/json';
const CHUNKED = 'Transfer-Encoding: chunked';

describe('the server', () => {
  it('answers its health', async () => {
    const answer = await send(request('GET /api/health HTTP/1.1', []));
    expect(answer).toMatch(/^HTTP\/1\.1 200 /);
    expect(answer).toContain('{"status":"ok","contractVersion":');
  });

  it('answers HEAD as GET, without the body', async () => {
    const answer = await send(request('HEAD /api/health HTTP/1.1', []));
    expect(answer).toMatch(/^HTTP\/1\.1 200 /);
    expect(answer).toMatch(/\r\n\r\n$/);
    const none = request('HEAD /api/none HTTP/1.1', [signedIn()]);
    expect(await statusOf(none)).toBe(404);
  });

  // Node refuses these before a route is reached. The spec says so: no error of the contract.
  // The same for an address that is none: there is nothing to compare then.
  it.each<[string, string, string[], number | undefined]>([
    ['OPTIONS *', 'OPTIONS * HTTP/1.1', ['OWN'], 400],
    ['no Host', 'GET /api/health HTTP/1.1', [], 400],
    ['no Host, as HTTP/1.0 allows', 'GET /api/health HTTP/1.0', [], 400],
    ['an empty Host', 'GET /api/health HTTP/1.1', ['Host:'], 400],
    [
      'a Host that is none',
      'GET /api/health HTTP/1.1',
      [`Host: ${MARK} x/y`],
      400,
    ],
    ['a target that is none', `GET ${MARK} HTTP/1.1`, ['OWN'], 400],
    ['an encoded way up', 'GET /api/x/%2e%2e/health HTTP/1.1', ['OWN'], 400],
    ['no HTTP', MARK, [], 400],
    ['Expect', 'GET / HTTP/1.1', ['OWN', `Expect: ${MARK}`], 417],
    ['long headers', 'GET / HTTP/1.1', ['OWN', `X: ${MARK.repeat(5e3)}`], 431],
    ['CONNECT', `CONNECT ${MARK}:80 HTTP/1.1`, ['OWN'], undefined],
  ])('gives %s at most a status', async (_what, line, headers, status) => {
    const answer = await send(
      raw(
        line,
        headers.map((header) => header.replace('OWN', `Host: ${own}`))
      )
    );
    if (status === undefined) expect(answer).toBe('');
    else expect(answer).toContain(`HTTP/1.1 ${status} `);
    expect(answer).not.toContain(MARK);
    expect(answer).not.toContain('"code"');
    const next = await send(request('GET /api/health HTTP/1.1', []));
    expect(next).toMatch(/^HTTP\/1\.1 200 /);
  });

  // `fetch` sends a Host of its own, whatever a test says. A socket does not.
  describe('for the page of the dashboard', () => {
    const cross = 'Sec-Fetch-Site: cross-site';

    it('sends it from a link, and its files only to it', async () => {
      const page = await send(request('GET / HTTP/1.1', [cross]));
      expect(page).toMatch(/^HTTP\/1\.1 200 /);
      expect(page).toMatch(/^content-security-policy: default-src 'none';/im);
      expect(page).toContain('content="1.2.3"');
      const script = 'GET /main-1.js HTTP/1.1';
      expect(await statusOf(request(script, []))).toBe(200);
      expect(await statusOf(request(script, [cross]))).toBe(403);
    });

    it.each<[string, string, string[]]>([
      ['another name', 'GET / HTTP/1.1', ['Host: evil.test']],
      ['a name with the right port', 'GET / HTTP/1.1', ['Host: evil.test:OWN']],
      ['localhost', 'GET / HTTP/1.1', ['Host: localhost:OWN']],
      ['a second Host', 'GET / HTTP/1.1', ['OWN', 'Host: evil.test']],
      ['a second Host first', 'GET / HTTP/1.1', ['Host: evil.test', 'OWN']],
      ['an address in the line', 'GET http://evil.test/ HTTP/1.1', ['OWN']],
    ])('refuses it under %s', async (_what, line, headers) => {
      const all = headers.map((header) =>
        header === 'OWN' ? `Host: ${own}` : header.replace('OWN', own.slice(10))
      );
      const answer = await send(raw(line, all));
      expect(answer).toMatch(/^HTTP\/1\.1 40[03] /);
      expect(answer).not.toContain('<html>');
      // The same for a file of it.
      const file = line.replace('/ HTTP', '/main-1.js HTTP');
      expect(await send(raw(file, all))).toMatch(/^HTTP\/1\.1 40[03] /);
    });

    it('answers HEAD and an unchanged page without a body', async () => {
      const head = await send(request('HEAD / HTTP/1.1', []));
      expect(head).toMatch(/^HTTP\/1\.1 200 [^]*\r\n\r\n$/);
      const [, mark] = /^etag: (.+)\r$/im.exec(head) ?? [];
      const again = request('GET / HTTP/1.1', [`If-None-Match: ${mark}`]);
      expect(await send(again)).toMatch(/^HTTP\/1\.1 304 [^]*\r\n\r\n$/);
    });

    it('sends nothing that is not in its folder', async () => {
      for (const target of [
        '/index.html',
        '/../hub.log',
        '/..%2fhub.log',
        '/logs/hub.log',
        '/%2e%2e/%2e%2e/index.js',
        '/media/..%5c..%5cindex.js',
        '/media',
      ])
        expect(
          await statusOf(request(`GET ${target} HTTP/1.1`, [])),
          target
        ).toBeOneOf([400, 401]);
    });
  });

  it('listens on 127.0.0.1 and on no other address', async () => {
    const others = Object.values(os.networkInterfaces())
      .flat()
      .filter((net) => net !== undefined && net.address !== '127.0.0.1')
      .map((net) => (net?.scopeid ? undefined : net?.address))
      .filter((address) => address !== undefined);
    for (const host of [...others, '::1', '127.0.0.2']) {
      const connected = await new Promise((resolve) => {
        const socket = net.connect({ host, port: server.port, timeout: 1000 });
        const finish = (result: boolean) => () => {
          socket.destroy();
          resolve(result);
        };
        socket.on('connect', finish(true));
        socket.on('error', finish(false));
        socket.on('timeout', finish(false));
      });
      expect(connected, host).toBe(false);
    }
  });

  it('ignores a body on a GET', async () => {
    const body = JSON.stringify({ [MARK]: 1 });
    const answer = await send(
      request(
        'GET /api/health HTTP/1.1',
        [JSON_TYPE, `Content-Length: ${body.length}`],
        body
      )
    );
    expect(answer).toMatch(/^HTTP\/1\.1 200 /);
    expect(answer).not.toContain(MARK);
  });

  it('reads a body that comes in parts, and without its length', async () => {
    const body = JSON.stringify({ idempotencyKey: ID, text: 'äöü €' });
    const answer = await send(
      request('POST /api/test/echo HTTP/1.1', [signedIn(), JSON_TYPE, CHUNKED]),
      chunk(body.slice(0, 60)),
      chunk(body.slice(60)),
      '0\r\n\r\n'
    );
    expect(answer).toMatch(/^HTTP\/1\.1 200 /);
    expect(answer).toContain('äöü €');
  });

  it('stops reading a body without a length at its limit', async () => {
    const part = chunk('x'.repeat(16 * 1024));
    const answer = await send(
      request('POST /api/test/echo HTTP/1.1', [signedIn(), JSON_TYPE, CHUNKED]),
      // It never says that it is done.
      ...Array(8).fill(part)
    );
    expect(answer).toMatch(/^HTTP\/1\.1 400 /);
    expect(answer).toContain('64 kB');
  });

  // Whoever is hung up on while still sending can lose the answer, seen on Windows.
  it.each<[string, string, string[], string]>([
    ['is too large', '/api/test/echo', ['ME', JSON_TYPE], '64 kB'],
    [
      'has another type',
      '/api/test/echo',
      ['ME', 'Content-Type: text/plain'],
      'type',
    ],
    ['no route wants', '/api/none', ['ME', JSON_TYPE], 'no such route'],
    ['nobody may send', '/api/test/echo', [JSON_TYPE], 'NOT_SIGNED_IN'],
    [
      'a foreign page sends',
      '/api/sign-in',
      ['Origin: https://evil.test', 'Content-Type: text/plain'],
      'NOT_ALLOWED',
    ],
  ])(
    'answers a client whose long body %s',
    async (_what, to, headers, says) => {
      const size = 400 * 1024;
      const answer = await send(
        request(`POST ${to} HTTP/1.1`, [
          ...headers.map((header) => header.replace('ME', signedIn())),
          `Content-Length: ${size}`,
        ]),
        ...Array(8).fill('x'.repeat(size / 8))
      );
      expect(answer).toMatch(/^HTTP\/1\.1 40[0134] /);
      expect(answer).toContain(says);
    }
  );

  it('goes on after a client that leaves in the middle of a body', async () => {
    await new Promise<void>((resolve) => {
      const socket = net.connect(server.port, '127.0.0.1', () => {
        socket.write(
          request('POST /api/test/echo HTTP/1.1', [
            signedIn(),
            JSON_TYPE,
            'Content-Length: 1000',
          ]) + `{"${MARK}`
        );
        setTimeout(() => socket.destroy(), 50);
      });
      socket.on('close', () => resolve());
    });
    const answer = await send(request('GET /api/health HTTP/1.1', []));
    expect(answer).toMatch(/^HTTP\/1\.1 200 /);
    const log = fs.readFileSync(hubLogFile(state), 'utf-8');
    expect(log).not.toContain('request-failed');
  });
});

describe('what was sent', () => {
  it('comes back nowhere, and is not in the log', async () => {
    // What a package prints ends up in logs/hub.stderr.log.
    const printed: unknown[] = [];
    for (const method of ['log', 'info', 'warn', 'error'] as const) {
      vi.spyOn(console, method).mockImplementation((...args) => {
        printed.push(...args.map((arg) => (arg as Error)?.stack ?? arg));
      });
    }
    const lines = [
      `GET /${MARK} HTTP/1.1`,
      `GET /api/health/${MARK}?${MARK}=${MARK} HTTP/1.1`,
      `${MARK} /api/health HTTP/1.1`,
      `GET /api/%zz${MARK} HTTP/1.1`,
      `POST /api/test/echo?${MARK} HTTP/1.1`,
      `POST /api/test/fault?${MARK} HTTP/1.1`,
      `GET /api/test/wrong?${MARK} HTTP/1.1`,
    ];
    const bodies = [
      MARK,
      `{"${MARK}": ${MARK}`,
      JSON.stringify({ text: MARK }),
      JSON.stringify({ idempotencyKey: MARK, text: MARK }),
      JSON.stringify({ idempotencyKey: ID, text: 'x', [MARK]: MARK }),
    ];
    /** Good enough to get as far as the handler that fails. */
    const good = JSON.stringify({ idempotencyKey: ID, text: MARK });
    const bodiesOf = (line: string) => {
      if (!line.startsWith('POST')) return [''];
      return line.includes('fault') ? [...bodies, good] : bodies;
    };
    const types = [JSON_TYPE, `Content-Type: ${MARK}/x`];
    // The first gets as far as a route, and each of the others is stopped by another check.
    const senders = [
      [signedIn()],
      [`Authorization: Bearer ${MARK}`],
      [signedIn(), `Origin: https://${MARK}.test`],
      [signedIn(), `Sec-Fetch-Site: ${MARK}`],
    ];
    const requests = lines.flatMap((line) =>
      types.flatMap((type) =>
        bodiesOf(line).flatMap((body) =>
          senders.map((sender) =>
            request(
              line,
              [
                type,
                `X-${MARK}: ${MARK}`,
                `Cookie: ${MARK}=${MARK}`,
                ...sender,
                `Content-Length: ${body.length}`,
              ],
              body
            )
          )
        )
      )
    );
    for (const host of [MARK, `${MARK}:99999`, `${MARK} x/y`, `@${MARK}`, ''])
      requests.push(raw('GET /api/none HTTP/1.1', [`Host: ${host}`]));
    expect(requests.length).toBeGreaterThan(80);
    // At once: they have nothing to do with each other.
    const answers = await Promise.all(requests.map((text) => send(text)));
    for (const [i, answer] of answers.entries()) {
      expect(answer, requests[i]).toMatch(/^HTTP\/1\.1 [45]/);
      expect(answer, requests[i]).not.toContain(MARK);
      expect(answer, requests[i]).not.toContain(credential);
    }
    vi.restoreAllMocks();
    expect(String(printed)).not.toContain(MARK);
    const log = fs.readFileSync(hubLogFile(state), 'utf-8');
    expect(log).not.toContain(MARK);
    // The faults are there, so the log was in use.
    expect(log).toContain('"route":"fault"');
    expect(log).toContain('"route":"wrong"');
  });
});

describe('the gate, over a real socket', () => {
  const HEALTH = 'GET /api/health HTTP/1.1';
  /** Needs the scope `content`. Its answer is a fault, so 500 says that it was reached. */
  const SCOPED = 'GET /api/test/wrong HTTP/1.1';
  const REACHED = 500;

  it.each<[string, string, string[], number]>([
    ['the right one', HEALTH, ['Host: OWN'], 200],
    ['a name that leads here', HEALTH, ['Host: evil.test:PORT'], 403],
    ['localhost', HEALTH, ['Host: localhost:PORT'], 403],
    ['no port', HEALTH, ['Host: 127.0.0.1'], 403],
    ['a second one', HEALTH, ['Host: OWN', 'Host: evil.test'], 403],
    ['a second one before it', HEALTH, ['Host: evil.test', 'Host: OWN'], 403],
    ['the same one twice', HEALTH, ['Host: OWN', 'host: OWN'], 403],
    ['HTTP/1.0', 'GET /api/health HTTP/1.0', ['Host: OWN'], 200],
    [
      'HTTP/1.0 and another name',
      'GET /api/health HTTP/1.0',
      ['Host: evil.test'],
      403,
    ],
    [
      'the whole address in the first line',
      'GET http://OWN/api/health HTTP/1.1',
      ['Host: OWN'],
      200,
    ],
    [
      'another one in the first line',
      'GET http://evil.test/api/health HTTP/1.1',
      ['Host: OWN'],
      403,
    ],
    [
      'one in the first line that only begins like it',
      'GET http://OWN@evil.test/api/health HTTP/1.1',
      ['Host: OWN'],
      403,
    ],
    [
      'a user name in the first line',
      'POST http://x@OWN/api/sign-in HTTP/1.1',
      ['Host: OWN'],
      403,
    ],
    [
      'the right one only in the first line',
      'GET http://OWN/api/health HTTP/1.1',
      ['Host: evil.test'],
      403,
    ],
  ])('looks at the address: %s', async (_what, line, headers, status) => {
    const fill = (text: string) =>
      text.replaceAll('OWN', own).replaceAll('PORT', String(server.port));
    const text = raw(fill(line), headers.map(fill));
    expect(await statusOf(text)).toBe(status);
  });

  it.each<[string, string[], number]>([
    ['no page at all', [], 200],
    ['a page of the hub', ['Origin: http://OWN'], 200],
    ['another site', ['Origin: https://evil.test'], 403],
    ['another site, on a plain GET', ['Sec-Fetch-Site: cross-site'], 403],
    ['another port', ['Sec-Fetch-Site: same-site'], 403],
    ['two', ['Origin: http://OWN', 'Origin: https://evil.test'], 403],
    ['two, the other way', ['Origin: null', 'origin: http://OWN'], 403],
    ['two sites', ['Sec-Fetch-Site: none', 'Sec-Fetch-Site: none'], 403],
  ])('looks at the page that asks: %s', async (_what, headers, status) => {
    const text = headers.map((header) => header.replace('OWN', own));
    expect(await statusOf(request(HEALTH, text))).toBe(status);
  });

  it.each<[string, string, string[], number]>([
    ['one that it knows', SCOPED, ['Authorization: Bearer ME'], REACHED],
    ['none', SCOPED, [], 401],
    ['another scheme', SCOPED, ['Authorization: Basic ME'], 401],
    [
      'two',
      SCOPED,
      ['Authorization: Bearer ME', 'Authorization: Bearer x'],
      401,
    ],
    [
      'two, the other way',
      SCOPED,
      ['authorization: Bearer x', 'AUTHORIZATION: Bearer ME'],
      401,
    ],
    [
      'one in the query',
      SCOPED.replace(' HTTP', '?access_token=ME HTTP'),
      [],
      401,
    ],
    ['one in a cookie', SCOPED, ['Cookie: Authorization=Bearer%20ME'], 401],
    ['none, for an encoded path', 'GET /api/test/%77rong HTTP/1.1', [], 401],
    [
      'one, for an encoded path',
      'GET /api/test/%77rong HTTP/1.1',
      ['Authorization: Bearer ME'],
      REACHED,
    ],
    [
      'none, for a path that goes up from a public one',
      'GET /api/health/../test/wrong HTTP/1.1',
      [],
      401,
    ],
    [
      'none, for a path with two slashes',
      'GET //api/test/wrong HTTP/1.1',
      [],
      401,
    ],
    ['none, for a path that nobody has', 'GET /api/none HTTP/1.1', [], 401],
    ['none, with another method', 'DELETE /api/test/wrong HTTP/1.1', [], 401],
    ['none, with a method in small letters', 'get /api/none HTTP/1.1', [], 400],
  ])('looks at the credential: %s', async (_what, line, headers, status) => {
    const fill = (text: string) => text.replace('ME', credential);
    expect(await statusOf(request(fill(line), headers.map(fill)))).toBe(status);
  });

  it('takes no credential that comes after the body', async () => {
    const text =
      request('POST /api/test/approve HTTP/1.1', [
        JSON_TYPE,
        CHUNKED,
        'Trailer: Authorization',
      ]) +
      chunk(JSON.stringify({ idempotencyKey: ID })) +
      `0\r\n${signedIn()}\r\n\r\n`;
    expect(await statusOf(text)).toBe(401);
  });

  it('gives a page that asks first no header that allows anything', async () => {
    const answer = await send(
      request('OPTIONS /api/test/approve HTTP/1.1', [
        'Origin: https://evil.test',
        'Access-Control-Request-Method: POST',
        'Access-Control-Request-Headers: authorization',
      ])
    );
    expect(answer).toMatch(/^HTTP\/1\.1 403 /);
    expect(answer).not.toMatch(/access-control|allow:/i);
  });

  // The stream is the one path that makes a WebSocket of it: stream.int.test.ts.
  // No other route gets as far as its function: 500 would say so. The gate is still first.
  it.each<[string, string, string[], number]>([
    ['a page elsewhere', HEALTH, ['Origin: https://evil.test'], 403],
    ['nobody', SCOPED, [], 401],
    ['a client of the health', HEALTH, [], 400],
    ['a device with the scope', SCOPED, ['ME'], 400],
    [
      'the same with POST, of which the adapter makes a GET',
      SCOPED.replace('GET', 'POST'),
      ['ME'],
      400,
    ],
    ['a device, for no route', 'GET /api/none HTTP/1.1', ['ME'], 404],
  ])(
    'refuses an upgrade of a route: %s',
    async (_what, line, headers, status) => {
      const text = request(line, [
        'Upgrade: websocket',
        'Connection: Upgrade',
        'Sec-WebSocket-Version: 13',
        'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==',
        ...headers.map((header) => header.replace('ME', signedIn())),
      ]);
      expect(await statusOf(text)).toBe(status);
      const log = fs.readFileSync(hubLogFile(state), 'utf-8');
      expect(log).not.toContain('request-failed');
    }
  );

  // As a browser and `ws` send it: nobody asks for the connection to be closed, and this client
  // never closes its side. Before there was a stream, such a connection stayed open until the
  // stop. Since B-115 the hub closes it with its answer.
  it('answers an upgrade that it refuses, and can stop while the client stays', async () => {
    const upgrade = (target: string, host: string) =>
      new Promise<{ status: string; closed: Promise<unknown> }>(
        (resolve, reject) => {
          const socket = net.connect({
            port: server.port,
            host: '127.0.0.1',
            allowHalfOpen: true,
          });
          onTestFinished(() => void socket.destroy());
          const closed = new Promise((resolveClosed) => {
            socket.once('end', resolveClosed);
            socket.once('close', resolveClosed);
          });
          socket.once('connect', () =>
            socket.write(
              [
                `GET ${target} HTTP/1.1`,
                `Host: ${host}`,
                'Upgrade: websocket',
                'Connection: Upgrade',
                'Sec-WebSocket-Version: 13',
                'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==',
                '',
                '',
              ].join('\r\n')
            )
          );
          socket.setTimeout(5000, () => {
            socket.destroy();
            reject(new Error(`no answer to an upgrade of ${target}`));
          });
          socket.on('error', reject);
          socket.once('data', (data) => {
            socket.setTimeout(0);
            resolve({ status: String(data).slice(9, 12), closed });
          });
        }
      );
    const all = await Promise.all([
      // The right Host, and another address in the first line.
      upgrade('http://evil.test/api/health', own),
      upgrade('/api/health', 'evil.test'),
      upgrade('/api/test/wrong', own),
      upgrade('/api/none', own),
      upgrade('/api/health', own),
    ]);
    expect(all.map(({ status }) => status)).toEqual([
      '403',
      '403',
      '401',
      '401',
      '400',
    ]);
    await Promise.all(all.map(({ closed }) => closed));
    const started = Date.now();
    await server.stop(3000);
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it('looks at each request of a connection', async () => {
    const next = (host: string, ...headers: string[]) =>
      [HEALTH, `Host: ${host}`, ...headers, '', ''].join('\r\n');
    const good = next(own);
    const bad = next('evil.test');
    const last = next(own, 'Connection: close');
    const statuses = async (...parts: string[]) =>
      (await send(...parts)).match(/(?<=HTTP\/1\.1 )\d+/g);
    // One after the other, and all in one piece.
    expect(await statuses(good, bad, last)).toEqual(['200', '403', '200']);
    expect(await statuses(good + bad + last)).toEqual(['200', '403', '200']);
  });
});

describe('the sign-in', () => {
  const signIn = (body: object, headers: string[] = []) => {
    const text = JSON.stringify(body);
    return send(
      request(
        'POST /api/sign-in HTTP/1.1',
        [JSON_TYPE, `Content-Length: ${text.length}`, ...headers],
        text
      )
    );
  };
  const bodyOf = (answer: string) =>
    JSON.parse(answer.slice(answer.indexOf('\r\n\r\n')));
  const saved = () =>
    JSON.parse(fs.readFileSync(path.join(state, 'devices.json'), 'utf-8'))
      .devices as { id: string }[];

  it('gives a credential for a code, once', async () => {
    const code = devices.newCode();
    const answer = await signIn({ code }, [`Origin: http://${own}`]);
    expect(answer).toMatch(/^HTTP\/1\.1 200 /);
    const { credential: mine, device, ...rest } = bodyOf(answer);
    expect(rest).toEqual({});
    expect(device).toEqual({
      hubId: expect.any(String),
      id: saved().at(-1)?.id,
      place: 'this-machine',
      scopes: ['status', 'content', 'approve', 'control', 'admin'],
    });
    const line = 'GET /api/test/wrong HTTP/1.1';
    const headers = [`Authorization: Bearer ${mine}`];
    expect(await statusOf(request(line, headers))).toBe(500);

    const again = await signIn({ code });
    expect(again).toMatch(/^HTTP\/1\.1 401 /);
    expect(again.toLowerCase()).toContain('www-authenticate: bearer');
    expect(bodyOf(again).code).toBe('NOT_SIGNED_IN');
    expect(again).not.toContain(code);
    expect(saved()).toHaveLength(3);
  });

  it('refuses a page of another origin, and the code still works', async () => {
    const code = devices.newCode();
    const foreign = ['Origin: http://127.0.0.1:4200'];
    expect(await signIn({ code }, foreign)).toMatch(/^HTTP\/1\.1 403 /);
    expect(await signIn({ code })).toMatch(/^HTTP\/1\.1 200 /);
  });

  it.each([{}, { code: 5 }, { code: '' }, { code: MARK, more: 1 }])(
    'refuses the body %j',
    async (body) => {
      const answer = await signIn(body);
      expect(answer).toMatch(/^HTTP\/1\.1 400 /);
      expect(answer).not.toContain(MARK);
    }
  );

  it('hands out nothing that is not saved, and the code still works', async () => {
    const works = save;
    const code = devices.newCode();
    save = () =>
      Promise.reject(Object.assign(new Error(MARK), { code: 'ENOSPC' }));
    const answer = await signIn({ code });
    expect(answer).toMatch(/^HTTP\/1\.1 500 /);
    expect(Object.keys(bodyOf(answer))).toEqual(['code', 'message']);
    expect(bodyOf(answer).code).toBe('INTERNAL');
    expect(answer).not.toContain('mctl_');
    const log = fs.readFileSync(hubLogFile(state), 'utf-8');
    expect(log).toMatch(/"route":"signIn","error":"Error","code":"ENOSPC"/);

    save = works;
    expect(await signIn({ code })).toMatch(/^HTTP\/1\.1 200 /);
    // The command line, the browser of these tests, and this one.
    expect(saved()).toHaveLength(3);
  });

  it('leaves no credential and no code in any file', async () => {
    const codes = [devices.newCode(), devices.newCode(), 'wrong-code'];
    const answers = await Promise.all(codes.map((code) => signIn({ code })));
    const given = answers.slice(0, 2).map((answer) => bodyOf(answer));
    const files = fs
      .readdirSync(state, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => path.join(entry.parentPath, entry.name));
    expect(files.map((file) => path.basename(file)).sort()).toEqual([
      'devices.json',
      'hub.log',
    ]);
    const all = files.map((file) => fs.readFileSync(file, 'utf-8')).join('');
    for (const { credential: secret, device } of given) {
      expect(all).not.toContain(secret);
      // Who signed in is in the log, and in the list.
      expect(all.split(device.id)).toHaveLength(3);
    }
    for (const secret of [...codes, credential, devices.cliCredential])
      expect(all).not.toContain(secret);
  });

  // The rename is refused for as long as somebody has the file, as a scanner does.
  it.runIf(process.platform === 'win32')(
    'waits for a program that has the file',
    async () => {
      const file = path.join(state, 'devices.json').replaceAll("'", "''");
      const began = Date.now(); // MEASURE
      const holder = spawn(
        'powershell',
        [
          '-NoProfile',
          '-Command',
          // No cmdlet while the file is open: loading its module took longer than the hub waits.
          `$f = [IO.File]::Open('${file}', 'Open', 'Read', 'None'); [Console]::WriteLine('held'); [Threading.Thread]::Sleep(400); $f.Close()`,
        ],
        { windowsHide: true, stdio: ['ignore', 'pipe', 'inherit'] }
      );
      const ended = new Promise((resolve) => holder.once('close', resolve));
      await new Promise((resolve) => holder.stdout.once('data', resolve));
      console.log(`MEASURE holder ${Date.now() - began} ms`);
      expect(() => fs.readFileSync(path.join(state, 'devices.json'))).toThrow();
      const answer = await signIn({ code: devices.newCode() });
      expect(answer).toMatch(/^HTTP\/1\.1 200 /);
      await ended;
      expect(saved()).toHaveLength(3);
    }
  );

  // MEASURE: taken out again.
  it.runIf(process.platform === 'win32')(
    'MEASURE',
    async () => {
      const took = async (args: string[]) => {
        const began = Date.now();
        const child = spawn('powershell', args, {
          windowsHide: true,
          stdio: ['ignore', 'pipe', 'inherit'],
        });
        const ended = new Promise((resolve) => child.once('close', resolve));
        await new Promise((resolve) => child.stdout.once('data', resolve));
        const first = Date.now() - began;
        await ended;
        return `${first}/${Date.now() - began}`;
      };
      const say = '[Console]::WriteLine(1)';
      for (let i = 0; i < 4; i++)
        console.log(
          `MEASURE bare ${await took(['-NoProfile', '-Command', say])}, doctor ${await took(['-NoProfile', '-NonInteractive', '-Command', '$PSVersionTable.PSVersion.Major'])} ms`
        );
      const all = await Promise.all(
        [1, 2, 3, 4].map(() => took(['-NoProfile', '-Command', say]))
      );
      console.log(`MEASURE four at once ${all.join(', ')} ms`);
      const file = path.join(state, 'devices.json');
      const held = fs.openSync(file, fs.constants.O_RDONLY | 0x10000000);
      const codes = [
        () => fs.readFileSync(file),
        () => {
          fs.writeFileSync(`${file}.x`, 'x');
          fs.renameSync(`${file}.x`, file);
        },
      ].map((act) => {
        try {
          act();
          return 'worked';
        } catch (err) {
          return (err as NodeJS.ErrnoException).code;
        }
      });
      fs.closeSync(held);
      console.log(`MEASURE held by this process: ${codes.join(', ')}`);
    },
    120_000
  );
});
