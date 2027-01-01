import * as fs from 'fs';
import * as net from 'net';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  askHub,
  askHubForDevices,
  askHubForSecret,
  hubLockName,
  hubProcessName,
  hubRecordFile,
  isHubProcess,
  openHubChannel,
  readHubRecord,
  removeHubDevice,
  showDemo,
} from '@m-control/core';

/**
 * The side of `mctl`, against small servers that behave well or not. The hub itself is
 * tested in test/hub-*.int.test.ts.
 */

const LINUX = process.platform === 'linux';
const STATUS = { phase: 'running', pid: 5, version: '1.2.3-dev' };
const PROOF = 'the proof of this hub';
/** What the system says about the end of this process: it is still there. */
const ALIVE = process.pid;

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
): Promise<net.Server> {
  const server = net.createServer((socket) => {
    sockets.add(socket);
    socket.on('error', () => undefined);
    socket.on('data', (data) => onLine(socket, String(data)));
  });
  servers.push(server);
  await new Promise<void>((resolve, reject) =>
    server.once('error', reject).listen(name, resolve)
  );
  return server;
}

async function listenAsHub(
  onLine: (socket: net.Socket, line: string) => void,
  folder = state
): Promise<void> {
  const channel = openHubChannel(folder);
  const server = await listen(channel.address, onLine);
  server.once('close', channel.close);
}

/** An answer as it is. */
const answer = (value: unknown) => (socket: net.Socket) =>
  void socket.end(`${JSON.stringify(value)}\n`);
/** An answer of the hub that has the record. */
const proven = (value: object) => answer({ ...value, proof: PROOF });

const writeRecord = (record: object, folder = state) =>
  fs.writeFileSync(hubRecordFile(folder), JSON.stringify(record));

describe('askHub', () => {
  beforeEach(() => writeRecord({ pid: ALIVE, proof: PROOF }));

  it('says that nobody is there', async () => {
    const nobody = { outcome: 'nobody' };
    expect(await askHub(state, 'status')).toEqual(nobody);
    expect(await askHub(path.join(base, 'none'), 'status')).toEqual(nobody);
  });

  it('sends the command as one line, and gives the answer', async () => {
    const lines: string[] = [];
    await listenAsHub((socket, line) => {
      lines.push(line);
      proven(STATUS)(socket);
    });
    const got = await askHub(state, 'stop');
    expect(got).toEqual({ outcome: 'answered', status: STATUS });
    expect(lines).toEqual(['{"command":"stop"}\n']);
  });

  it('ignores a field of a newer hub', async () => {
    await listenAsHub(proven({ ...STATUS, more: 1 }));
    expect(await askHub(state, 'status')).toMatchObject({
      status: STATUS,
    });
  });

  /** As every hub has it. On Linux it shows whose a program is that says nothing. */
  const haveLock = () => listen(hubLockName(state) as string, () => undefined);

  it('gives up on a hub that does not answer, in time', async () => {
    await haveLock();
    await listenAsHub(() => undefined);
    const started = Date.now();
    const got = await askHub(state, 'status', { limitMs: 300 });
    expect(got).toEqual({ outcome: 'silent', reason: 'no answer' });
    expect(Date.now() - started).toBeLessThan(2000);
  });

  it('gives up on one that always hangs up, in time', async () => {
    await haveLock();
    await listenAsHub((socket) => void socket.end());
    const got = await askHub(state, 'status', { limitMs: 300 });
    expect(got.outcome).toBe('silent');
  });

  /** This process stands still, as one does that a busy machine gives no time. */
  const standStill = (ms: number) =>
    void Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

  // Seen on Windows as "silent" for a hub that only started and stopped (B-127).
  it('hears a hub whose answer came while this process stood still', async () => {
    await haveLock();
    await listenAsHub(proven(STATUS));
    const asked = askHub(state, 'status', { limitMs: 300 });
    standStill(600);
    expect(await asked).toEqual({ outcome: 'answered', status: STATUS });
  });

  it('gives a hub time to answer, also when the limit is nearly over', async () => {
    await haveLock();
    await listenAsHub(
      (socket) => void setTimeout(() => proven(STATUS)(socket), 50)
    );
    const got = await askHub(state, 'status', { limitMs: 1 });
    expect(got).toEqual({ outcome: 'answered', status: STATUS });
  });

  it('looks again when it stood still while the hub opened its channel', async () => {
    let opened: Promise<void> | undefined;
    const lock = await haveLock();
    lock.once('connection', () => {
      // Nobody had the channel at the look before this one.
      opened = listenAsHub(proven(STATUS));
      standStill(600);
    });
    lock.on('connection', (socket) => socket.destroy());
    const got = await askHub(state, 'status', { limitMs: 300 });
    await opened;
    expect(got).toEqual({ outcome: 'answered', status: STATUS });
  });

  it('says that a hub without a channel cannot be reached, in time', async () => {
    const lock = await haveLock();
    lock.on('connection', (socket) => socket.destroy());
    const started = Date.now();
    const got = await askHub(state, 'status', { limitMs: 300 });
    expect(got).toEqual({ outcome: 'unreachable' });
    expect(Date.now() - started).toBeLessThan(2000);
  });

  it.each([{ error: 'UNKNOWN_COMMAND' }, { phase: 'x' }, {}])(
    'takes %j of a hub for no answer',
    async (value) => {
      await listenAsHub(proven(value));
      expect((await askHub(state, 'status')).outcome).toBe('silent');
    }
  );

  it('waits for the end of the connection when it is told to', async () => {
    await listenAsHub((socket) => {
      socket.write(`${JSON.stringify({ ...STATUS, proof: PROOF })}\n`);
      setTimeout(() => socket.destroy(), 300);
    });
    const started = Date.now();
    const got = await askHub(state, 'stop', { untilClosed: true });
    expect(got).toMatchObject({ outcome: 'answered' });
    expect(Date.now() - started).toBeGreaterThan(250);
  });

  it('gives the answer also when the end does not come', async () => {
    await listenAsHub(
      (socket) =>
        void socket.write(`${JSON.stringify({ ...STATUS, proof: PROOF })}\n`)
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
    writeRecord({ pid: ALIVE, proof: PROOF }, long);
    await listenAsHub(proven(STATUS), long);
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
  beforeEach(() => writeRecord({ pid: ALIVE, proof: PROOF }));

  /** A hub that has proven itself, and says `value` to the question for a secret. */
  const hubThatSays = (value: object, lines: string[] = []) =>
    listenAsHub((socket, line) => {
      lines.push(line);
      proven(line.includes('status') ? STATUS : value)(socket);
    });

  it.each(['credential', 'code'] as const)(
    'gives the %s, and the port to use it at',
    async (what) => {
      const lines: string[] = [];
      const secret = { [what]: 'mctl_x', port: 29641 };
      await hubThatSays({ ...secret, more: 1 }, lines);
      const got = await askHubForSecret(state, what);
      expect(got).toEqual({ outcome: 'answered', secret });
      expect(lines).toEqual([
        '{"command":"status"}\n',
        `{"command":"${what}"}\n`,
      ]);
    }
  );

  // UNKNOWN_COMMAND: a hub that hands out none.
  it.each(['UNKNOWN_COMMAND', 'NOT_RUNNING'])(
    'says that the hub gives none: %s',
    async (reason) => {
      await hubThatSays({ error: reason });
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
  ])('takes %j for no answer, and quotes nothing of it', async (value) => {
    await hubThatSays(value);
    const got = await askHubForSecret(state, 'credential');
    expect(got.outcome).toBe('silent');
    expect(JSON.stringify(got)).not.toContain('mctl_x');
  });

  it('says that nobody is there', async () => {
    expect(await askHubForSecret(state, 'code')).toEqual({ outcome: 'nobody' });
  });

  it('does not believe one that proved itself only for the first question', async () => {
    await listenAsHub((socket, line) =>
      line.includes('status')
        ? proven(STATUS)(socket)
        : answer({ code: 'mctl_x', port: 1 })(socket)
    );
    const got = await askHubForSecret(state, 'code');
    expect(got.outcome).toBe('foreign');
    expect(JSON.stringify(got)).not.toContain('mctl_x');
  });
});

describe('the proof', () => {
  const GONE = 2 ** 30;
  const other = 'of somebody else';
  const older = (pid?: number) => ({ is: 'older', pid });
  /** Only Linux shows that no process of this user has the lock. */
  const wrong = LINUX ? null : { is: 'unwritten' };

  // Each takes the second that a real hub gets, so they all do it at once.
  it('is needed, and nothing stands in for it', async () => {
    /** The record, what the answer has on top of a status, and what else it can be. */
    const cases: [string, object | string | null, object, object | null][] = [
      ['no record', null, { proof: PROOF }, wrong],
      ['no record and no proof', null, {}, older()],
      ['a record that is cut off', '{"pid":1,"pro', { proof: PROOF }, wrong],
      ['another proof', { pid: ALIVE, proof: PROOF }, { proof: other }, wrong],
      ['no proof', { pid: ALIVE, proof: PROOF }, {}, older()],
      ['a list', { pid: ALIVE, proof: PROOF }, { proof: [PROOF] }, older()],
      ['empty ones', { pid: ALIVE, proof: '' }, { proof: '' }, older(ALIVE)],
      ['nulls', { pid: ALIVE, proof: null }, { proof: null }, older(ALIVE)],
      ['numbers', { pid: ALIVE, proof: 5 }, { proof: 5 }, older(ALIVE)],
      ['lists', { pid: ALIVE, proof: ['x'] }, { proof: ['x'] }, older(ALIVE)],
      ['none on both sides', { pid: ALIVE }, {}, older(ALIVE)],
      ['only the answer', { pid: ALIVE }, { proof: other }, older(ALIVE)],
      ['an old record of a process that is gone', { pid: GONE }, {}, older()],
    ];
    const results = cases.map(async ([what, record, says, orHub], i) => {
      const folder = path.join(base, `case ${i}`);
      fs.mkdirSync(folder);
      if (typeof record === 'string')
        fs.writeFileSync(hubRecordFile(folder), record);
      else if (record) writeRecord(record, folder);
      await listenAsHub(answer({ ...STATUS, ...says }), folder);
      const started = Date.now();
      const got = await askHub(folder, 'status', { limitMs: 100 });
      expect(got, what).toEqual({ outcome: 'foreign', orHub });
      // A real hub that starts or ends gets this time, whatever the limit is.
      expect(Date.now() - started, what).toBeGreaterThan(900);
    });
    await Promise.all(results);
  });

  it('is not in an answer that is no object', async () => {
    const texts = ['no JSON', 'null', '5', '"text"', '[]'];
    const results = texts.map(async (text, i) => {
      const folder = path.join(base, `case ${i}`);
      fs.mkdirSync(folder);
      writeRecord({ pid: ALIVE, proof: PROOF }, folder);
      await listenAsHub((socket) => void socket.end(`${text}\n`), folder);
      const got = await askHub(folder, 'status', { limitMs: 100 });
      expect(got.outcome, text).toBe('foreign');
    });
    await Promise.all(results);
  });

  it('is still missing when one that answered without it says nothing more', async () => {
    // With the lock of this process, silence alone would look like a hub that hangs.
    writeRecord({ pid: ALIVE, proof: PROOF });
    await listen(hubLockName(state) as string, () => undefined);
    let asked = 0;
    await listenAsHub((socket) => {
      if (asked++ === 0) answer({ ...STATUS, proof: other })(socket);
    });
    const got = await askHub(state, 'status', { limitMs: 300 });
    // This process has the lock, so it can be the hub all the same. Windows cannot tell.
    const pid = LINUX ? process.pid : undefined;
    expect(got).toEqual({
      outcome: 'foreign',
      orHub: { is: 'unwritten', pid },
    });
  });

  it('is not handed on', async () => {
    writeRecord({ pid: 7, proof: PROOF });
    await listenAsHub(proven(STATUS));
    const got = [await askHub(state, 'status'), readHubRecord(state)];
    expect(got).toEqual([{ outcome: 'answered', status: STATUS }, { pid: 7 }]);
  });

  it.each([
    ['before it answers', 0],
    ['only after some answers', 3],
  ])(
    'counts when a hub that starts has written its record %s',
    async (_what, tries) => {
      let asked = 0;
      await listenAsHub((socket) => {
        if (asked++ >= tries) writeRecord({ pid: ALIVE, proof: PROOF });
        proven(STATUS)(socket);
      });
      expect((await askHub(state, 'status')).outcome).toBe('answered');
    }
  );

  it('counts when the record is taken away with the answer', async () => {
    writeRecord({ pid: ALIVE, proof: PROOF });
    await listenAsHub((socket) => {
      fs.rmSync(hubRecordFile(state));
      proven(STATUS)(socket);
    });
    expect((await askHub(state, 'status')).outcome).toBe('answered');
  });

  it('is not expected from one that has nothing to say', async () => {
    // Nobody but this process can have the name, and only Linux can see that.
    writeRecord({ pid: GONE });
    await listen(hubLockName(state) as string, () => undefined);
    const got = await askHub(state, 'status', { limitMs: 200 });
    expect(got).toEqual(
      LINUX
        ? { outcome: 'unreachable' }
        : { outcome: 'foreign', orHub: { is: 'hanging' } }
    );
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

describe('showDemo', () => {
  beforeEach(() => writeRecord({ pid: ALIVE, proof: PROOF }));
  const demoThatSays = async (
    value: object,
    status: object = { demo: true }
  ) => {
    const lines: string[] = [];
    await listenAsHub((socket, line) => {
      lines.push(line);
      const isStatus = line.includes('"status"');
      proven(isStatus ? { ...STATUS, ...status } : value)(socket);
    });
    return lines;
  };

  it('sends what to show, after the hub has said that it is a demo', async () => {
    const lines = await demoThatSays({ shown: true });
    const at = '2027-01-01T12:00:00.000Z';
    expect(await showDemo(state, { scene: 'day', frame: 2, at })).toEqual({
      outcome: 'shown',
    });
    expect(await showDemo(state, { scene: 'one' })).toEqual({
      outcome: 'shown',
    });
    expect(lines).toEqual([
      '{"command":"status"}\n',
      `{"command":"demo","scene":"day","frame":2,"at":"${at}"}\n`,
      '{"command":"status"}\n',
      '{"command":"demo","scene":"one"}\n',
    ]);
  });

  it('tells a hub with real sessions nothing', async () => {
    const lines = await demoThatSays({ shown: true }, {});
    expect(await showDemo(state, { scene: 'day' })).toEqual({
      outcome: 'refused',
      reason: 'NO_DEMO',
    });
    expect(lines).toEqual(['{"command":"status"}\n']);
  });

  it('passes on why the demo does not show it', async () => {
    await demoThatSays({ error: 'NO_SUCH_SCENE', message: 'It has: day.' });
    expect(await showDemo(state, { scene: 'x' })).toEqual({
      outcome: 'refused',
      reason: 'NO_SUCH_SCENE',
      message: 'It has: day.',
    });
  });

  it('takes anything else for no answer, and says when nobody is there', async () => {
    expect(await showDemo(state, { scene: 'day' })).toEqual({
      outcome: 'nobody',
    });
    await demoThatSays({ shown: 'yes' });
    const got = await showDemo(state, { scene: 'day' });
    expect(got.outcome).toBe('silent');
  });
});

describe('the devices of a hub', () => {
  const ID = '9b2d7f34-0c1e-4f7a-8a55-1f2e3d4c5b6a';
  const DEVICE = {
    id: ID,
    client: 'browser',
    createdAt: null,
    open: 0,
    removable: true,
  };
  beforeEach(() => writeRecord({ pid: ALIVE, proof: PROOF }));
  /** Says its status, and `value` to every other question. */
  const hubThatSays = async (value: object) => {
    const lines: string[] = [];
    await listenAsHub((socket, line) => {
      lines.push(line);
      proven(line.includes('"status"') ? STATUS : value)(socket);
    });
    return lines;
  };

  it('are asked for when the hub has proven itself', async () => {
    const notWritten = { count: 1, fault: 'ENOSPC' };
    const lines = await hubThatSays({ devices: [DEVICE], notWritten });
    expect(await askHubForDevices(state)).toEqual({
      outcome: 'answered',
      status: STATUS,
      devices: [DEVICE],
      notWritten,
    });
    expect(lines).toEqual([
      '{"command":"status"}\n',
      '{"command":"devices"}\n',
    ]);
  });

  it('are named by their whole id for a removal', async () => {
    const lines = await hubThatSays({ removed: ID, streams: 2, written: true });
    expect(await removeHubDevice(state, ID)).toEqual({
      outcome: 'removed',
      streams: 2,
      fault: null,
    });
    expect(lines).toEqual([
      '{"command":"status"}\n',
      `{"command":"remove-device","id":"${ID}"}\n`,
    ]);
  });

  it.each<[object, string]>([
    [{ written: false, fault: 'ENOSPC' }, 'ENOSPC'],
    [{ written: false }, 'unknown'],
    [{ written: 'yes' }, 'unknown'],
    [{}, 'unknown'],
  ])('are out, but not for good, with %j', async (more, fault) => {
    await hubThatSays({ removed: ID, ...more });
    expect(await removeHubDevice(state, ID)).toEqual({
      outcome: 'removed',
      streams: 0,
      fault,
    });
  });

  it.each(['NOT_RUNNING', 'UNKNOWN_COMMAND'] as const)(
    'are not given, with the reason %s',
    async (error) => {
      await hubThatSays({ error });
      const refused = { outcome: 'refused', reason: error };
      expect(await askHubForDevices(state)).toEqual(refused);
      expect(await removeHubDevice(state, ID)).toEqual(refused);
    }
  );

  it('waits for a hub that has to wait for its disk', async () => {
    await listenAsHub((socket, line) => {
      if (line.includes('"status"')) return proven(STATUS)(socket);
      setTimeout(
        () => proven({ removed: ID, streams: 0, written: true })(socket),
        3500
      );
    });
    expect(await removeHubDevice(state, ID)).toMatchObject({ fault: null });
  });

  it('are not touched when nobody has proven to be the hub', async () => {
    writeRecord({ pid: ALIVE, proof: 'another one' });
    const lines = await hubThatSays({ removed: ID, streams: 0, written: true });
    expect((await removeHubDevice(state, ID)).outcome).toBe('foreign');
    expect((await askHubForDevices(state)).outcome).toBe('foreign');
    expect(lines.filter((line) => !line.includes('"status"'))).toEqual([]);
  });

  it('are none that an answer without sense has', async () => {
    expect(await askHubForDevices(state)).toEqual({ outcome: 'nobody' });
    expect(await removeHubDevice(state, ID)).toEqual({ outcome: 'nobody' });
    let value: object = {};
    await listenAsHub((socket, line) =>
      proven(line.includes('"status"') ? STATUS : value)(socket)
    );
    for (value of [
      {},
      { devices: 'x' },
      { devices: [null] },
      { devices: [{ ...DEVICE, id: 1 }] },
      { devices: [{ ...DEVICE, removable: undefined }] },
      { removed: true },
    ]) {
      const list = await askHubForDevices(state);
      expect(list).toEqual({
        outcome: 'silent',
        reason: 'an answer that is none of a hub',
      });
      const removal = await removeHubDevice(state, ID);
      expect(removal.outcome).toBe('silent');
    }
  });
});
