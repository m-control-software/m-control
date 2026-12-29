import * as fs from 'fs';
import * as net from 'net';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hubLogFile } from '@m-control/core';
import { ROUTES } from '@m-control/contracts';
import { createApi } from '../src/adapters/api';
import { describeFault, openLog } from '../src/adapters/log';
import { type RunningServer, startServer } from '../src/adapters/server';
import { health } from '../src/app/health';
import { TEST_HANDLERS, TEST_ROUTES } from './routes';

/** The API over a real port, as a client sends to it that does not keep to any rule. */

const ID = '3f0c1c52-7a5e-4a50-9d3a-5b1f0a7c9e11';
const MARK = 'MARKER';

let state: string;
let server: RunningServer;

beforeEach(async () => {
  state = fs.mkdtempSync(path.join(os.tmpdir(), 'hub server-'));
  const log = openLog(state);
  log.write('info', 'started');
  const api = createApi(
    { ...ROUTES, ...TEST_ROUTES },
    { health, ...TEST_HANDLERS },
    (route, fault) =>
      log.write('error', 'request-failed', { route, ...describeFault(fault) })
  );
  server = await startServer(api, 0);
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

const request = (line: string, headers: string[], body = '') =>
  [line, 'Host: x', 'Connection: close', ...headers, '', body].join('\r\n');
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
    expect(await send(request('HEAD /api/none HTTP/1.1', []))).toMatch(
      /^HTTP\/1\.1 404 /
    );
  });

  // Node refuses these before a route is reached. The spec says so: no error of the contract.
  it.each([
    ['OPTIONS *', request('OPTIONS * HTTP/1.1', []), 400],
    ['no Host', 'GET /api/health HTTP/1.1\r\nConnection: close\r\n\r\n', 400],
    ['no HTTP', `${MARK}\r\n\r\n`, 400],
    ['Expect', request('GET / HTTP/1.1', [`Expect: ${MARK}`]), 417],
    [
      'long headers',
      request('GET / HTTP/1.1', [`X: ${MARK.repeat(5e3)}`]),
      431,
    ],
    ['CONNECT', request(`CONNECT ${MARK}:80 HTTP/1.1`, []), undefined],
  ])('gives %s at most a status', async (_what, text, status) => {
    const answer = await send(text);
    if (status === undefined) expect(answer).toBe('');
    else expect(answer).toContain(`HTTP/1.1 ${status} `);
    expect(answer).not.toContain(MARK);
    expect(answer).not.toContain('"code"');
    const next = await send(request('GET /api/health HTTP/1.1', []));
    expect(next).toMatch(/^HTTP\/1\.1 200 /);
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
      request('POST /api/test/echo HTTP/1.1', [JSON_TYPE, CHUNKED]),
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
      request('POST /api/test/echo HTTP/1.1', [JSON_TYPE, CHUNKED]),
      // It never says that it is done.
      ...Array(8).fill(part)
    );
    expect(answer).toMatch(/^HTTP\/1\.1 400 /);
    expect(answer).toContain('64 kB');
  });

  // Whoever is hung up on while still sending can lose the answer, seen on Windows.
  it.each([
    ['is too large', '/api/test/echo', JSON_TYPE, '64 kB'],
    ['has another type', '/api/test/echo', 'Content-Type: text/plain', 'type'],
    ['no route wants', '/api/none', JSON_TYPE, 'no such route'],
  ])('answers a client whose long body %s', async (_what, to, type, says) => {
    const size = 400 * 1024;
    const answer = await send(
      request(`POST ${to} HTTP/1.1`, [type, `Content-Length: ${size}`]),
      ...Array(8).fill('x'.repeat(size / 8))
    );
    expect(answer).toMatch(/^HTTP\/1\.1 40[04] /);
    expect(answer).toContain(says);
  });

  it('goes on after a client that leaves in the middle of a body', async () => {
    await new Promise<void>((resolve) => {
      const socket = net.connect(server.port, '127.0.0.1', () => {
        socket.write(
          request('POST /api/test/echo HTTP/1.1', [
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
    const types = [JSON_TYPE, `Content-Type: ${MARK}/x`];
    let answers = 0;
    for (const line of lines) {
      for (const type of types) {
        for (const body of line.startsWith('POST') ? bodies : ['']) {
          const headers = [
            type,
            `X-${MARK}: ${MARK}`,
            `Origin: https://${MARK}.test`,
            `Authorization: Bearer ${MARK}`,
            `Cookie: ${MARK}=${MARK}`,
            `Content-Length: ${body.length}`,
          ];
          const answer = await send(request(line, headers, body));
          expect(answer, `${line} ${type} ${body}`).toMatch(/^HTTP\/1\.1 [45]/);
          expect(answer, `${line} ${type} ${body}`).not.toContain(MARK);
          answers++;
        }
      }
    }
    expect(answers).toBeGreaterThan(20);
    for (const host of [MARK, `${MARK}:99999`, `${MARK} x/y`, `@${MARK}`, '']) {
      const line = 'GET /api/none HTTP/1.1';
      const all = request(line, []).replace('Host: x', `Host: ${host}`);
      expect(await send(all), host).toMatch(/^HTTP\/1\.1 4/);
      expect(await send(all), host).not.toContain(MARK);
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
