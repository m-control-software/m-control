import * as fs from 'fs';
import * as net from 'net';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  askHub,
  askHubForSecret,
  hubLockName,
  hubProcessName,
  hubRecordFile,
  isHubProcess,
  openHubChannel,
  readHubRecord,
} from '@m-control/core';

/**
 * The side of `mctl`, against small servers that behave well or not. The hub itself is
 * tested in test/hub-*.int.test.ts.
 */

const LINUX = process.platform === 'linux';
const STATUS = { phase: 'running', pid: 5, version: '1.2.3-dev' };

let base: string;
let state: string;
let servers: net.Server[];
let sockets: Set<net.Socket>;

beforeEach(() => {
  base = fs.mkdtempSync(path.join(os.tmpdir(), 'hub channel-'));
  state = path.join(base, 'state');
  fs.mkdirSync(state);
  servers = [];
  sockets = new Set();
});

afterEach(async () => {
  for (const socket of sockets) socket.destroy();
  for (const server of servers) {
    await new Promise((resolve) => server.close(resolve));
  }
  fs.rmSync(base, { recursive: true, force: true, maxRetries: 5 });
});

/** Listens on a name of the folder, and does `onLine` with each request. */
async function listen(
  name: string,
  onLine: (socket: net.Socket, line: string) => void
): Promise<void> {
  const server = net.createServer((socket) => {
    sockets.add(socket);
    socket.on('error', () => undefined);
    socket.on('data', (data) => onLine(socket, String(data)));
  });
  servers.push(server);
  await new Promise<void>((resolve, reject) =>
    server.once('error', reject).listen(name, resolve)
  );
}

async function listenAsHub(
  onLine: (socket: net.Socket, line: string) => void,
  folder = state
): Promise<void> {
  const channel = openHubChannel(folder);
  await listen(channel.address, onLine);
  servers.at(-1)?.once('close', channel.close);
}

const answer = (value: unknown) => (socket: net.Socket) =>
  void socket.end(`${JSON.stringify(value)}\n`);

describe('askHub', () => {
  it('says that nobody is there', async () => {
    const nobody = { outcome: 'nobody' };
    expect(await askHub(state, 'status')).toEqual(nobody);
    expect(await askHub(path.join(base, 'none'), 'status')).toEqual(nobody);
  });

  it('sends the command as one line, and gives the answer', async () => {
    const lines: string[] = [];
    await listenAsHub((socket, line) => {
      lines.push(line);
      answer(STATUS)(socket);
    });
    const got = await askHub(state, 'stop');
    expect(got).toEqual({ outcome: 'answered', status: STATUS });
    expect(lines).toEqual(['{"command":"stop"}\n']);
  });

  it('ignores a field of a newer hub', async () => {
    await listenAsHub(answer({ ...STATUS, more: 1 }));
    expect(await askHub(state, 'status')).toMatchObject({
      status: STATUS,
    });
  });

  it('gives up on a hub that does not answer, in time', async () => {
    await listenAsHub(() => undefined);
    const started = Date.now();
    const got = await askHub(state, 'status', { limitMs: 300 });
    expect(got).toEqual({ outcome: 'silent', reason: 'no answer' });
    expect(Date.now() - started).toBeLessThan(2000);
  });

  it('gives up on one that always hangs up, in time', async () => {
    await listenAsHub((socket) => void socket.end());
    const got = await askHub(state, 'status', { limitMs: 300 });
    expect(got.outcome).toBe('silent');
  });

  it.each(['no JSON', null, 5, { error: 'UNKNOWN_COMMAND' }, { phase: 'x' }])(
    'takes %j for no answer of a hub',
    async (value) => {
      await listenAsHub(
        typeof value === 'string'
          ? (socket) => void socket.end(`${value}\n`)
          : answer(value)
      );
      expect((await askHub(state, 'status')).outcome).toBe('silent');
    }
  );

  it('waits for the end of the connection when it is told to', async () => {
    await listenAsHub((socket) => {
      socket.write(`${JSON.stringify(STATUS)}\n`);
      setTimeout(() => socket.destroy(), 300);
    });
    const started = Date.now();
    const got = await askHub(state, 'stop', { untilClosed: true });
    expect(got).toMatchObject({ outcome: 'answered' });
    expect(Date.now() - started).toBeGreaterThan(250);
  });

  it('gives the answer also when the end does not come', async () => {
    await listenAsHub(
      (socket) => void socket.write(`${JSON.stringify(STATUS)}\n`)
    );
    const got = await askHub(state, 'stop', {
      limitMs: 300,
      untilClosed: true,
    });
    expect(got).toMatchObject({ outcome: 'answered' });
  });

  it('works in a folder with a long path, and through another path to it', async () => {
    const long = path.join(state, 'x'.repeat(90), 'y'.repeat(60));
    fs.mkdirSync(long, { recursive: true });
    const link = path.join(base, 'link');
    fs.symlinkSync(long, link, 'junction');
    await listenAsHub(answer(STATUS), long);
    for (const folder of [long, link]) {
      expect(await askHub(folder, 'status')).toMatchObject({ status: STATUS });
    }
    expect(hubLockName(link)).toBe(hubLockName(long));
    expect(hubLockName(state)).not.toBe(hubLockName(long));
  });

  it.runIf(process.platform === 'win32')(
    'takes no notice of upper and lower case on Windows',
    () => {
      expect(hubLockName(state.toUpperCase())).toBe(hubLockName(state));
    }
  );

  it.runIf(LINUX)('leaves no handle of the folder open', async () => {
    const open = () => fs.readdirSync('/proc/self/fd').length;
    await askHub(state, 'status');
    const before = open();
    for (let i = 0; i < 20; i++) await askHub(state, 'status');
    expect(open()).toBeLessThan(before + 5);
  });
});

describe('askHubForSecret', () => {
  it.each(['credential', 'code'] as const)(
    'gives the %s, and the port to use it at',
    async (what) => {
      const lines: string[] = [];
      const secret = { [what]: 'mctl_x', port: 29641 };
      await listenAsHub((socket, line) => {
        lines.push(line);
        answer({ ...secret, more: 1 })(socket);
      });
      const got = await askHubForSecret(state, what);
      expect(got).toEqual({ outcome: 'answered', secret });
      expect(lines).toEqual([`{"command":"${what}"}\n`]);
    }
  );

  // UNKNOWN_COMMAND: a hub from before there was a credential.
  it.each(['UNKNOWN_COMMAND', 'NOT_RUNNING'])(
    'says that the hub gives none: %s',
    async (reason) => {
      await listenAsHub(answer({ error: reason }));
      expect(await askHubForSecret(state, 'code')).toEqual({
        outcome: 'refused',
        reason,
      });
    }
  );

  it.each([
    { credential: 'mctl_x' },
    { credential: '', port: 1 },
    { credential: 5, port: 1 },
    { credential: 'mctl_x', port: '1' },
    { credential: 'mctl_x', port: 0 },
    { credential: 'mctl_x', port: 65536 },
    { credential: 'mctl_x', port: null },
    { code: 'mctl_x', port: 1 },
    STATUS,
    null,
  ])('takes %j for no answer, and quotes nothing of it', async (value) => {
    await listenAsHub(answer(value));
    const got = await askHubForSecret(state, 'credential');
    expect(got.outcome).toBe('silent');
    expect(JSON.stringify(got)).not.toContain('mctl_x');
  });

  it('says that nobody is there', async () => {
    expect(await askHubForSecret(state, 'code')).toEqual({ outcome: 'nobody' });
  });
});

describe('isHubProcess', () => {
  const name = (pid: number) => hubProcessName(state, pid) as string;

  it('is false for a process that is not the hub', async () => {
    expect(await isHubProcess(state, process.pid)).toBe(false);
    expect(await isHubProcess(path.join(base, 'none'), 1)).toBe(false);
  });

  it('is true for the one that holds the name, also when it hangs', async () => {
    await listen(name(process.pid), () => undefined);
    expect(await isHubProcess(state, process.pid, 200)).toBe(true);
    expect(await isHubProcess(state, process.pid + 1, 200)).toBe(false);
  });
});

describe('readHubRecord', () => {
  it.each([
    ['is not there', undefined],
    ['is empty', ''],
    ['is half written', '{ "pid": 1'],
    ['is null', 'null'],
    ['has no process id', '{}'],
    ['has a process id that is none', '{ "pid": -1 }'],
  ])('gives nothing when the file %s', (_what, content) => {
    if (content !== undefined) {
      fs.writeFileSync(hubRecordFile(state), content);
    }
    expect(readHubRecord(state)).toBeUndefined();
  });

  it('gives what a hub has written', () => {
    fs.writeFileSync(hubRecordFile(state), JSON.stringify({ pid: 7 }));
    expect(readHubRecord(state)).toEqual({ pid: 7 });
  });
});
