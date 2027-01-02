import { execFileSync, spawn } from 'child_process';
import * as fs from 'fs';
import * as http from 'http';
import * as net from 'net';
import * as os from 'os';
import * as path from 'path';
import { HookEvent } from '@m-control/contracts';
import { hubRecordFile, openHubChannel } from '@m-control/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The program that an agent runs for a hook, as a process, with a hub that the test plays. So it is also the proof
 * that it finds the channel where core puts it, on Windows and on Linux. With a real hub: hub-hooks.int.test.ts.
 */

vi.setConfig({ testTimeout: 60_000 });

const PROGRAM = path.resolve(__dirname, '../apps/hook/report.js');
const MARK = 'zebra';
const PROOF = 'the-proof-of-this-hub';
const CREDENTIAL = 'mctl_hook-of-the-tests';
const payload = {
  session_id: 'a-session',
  transcript_path: `/home/${MARK}/x.jsonl`,
  cwd: `/work/${MARK}`,
  hook_event_name: 'PermissionRequest',
  tool_name: MARK,
  tool_input: { command: `rm -r ${MARK}` },
  user_email: `${MARK}@example.com`,
};

/**
 * Loaded into the program first. It writes down what a hook may never do: start a program, or write a file. A test
 * that only looked at the folder would not see a file elsewhere.
 */
const TRAP = `
const fs = require('fs');
// Opened before: the functions below use each other.
const trap = fs.openSync(process.env.TRAP_FILE, 'a');
const told = (what) => fs.writeSync(trap, what + '\\n');
const replace = (from, name) => {
  const was = from[name];
  from[name] = (...args) => (told(name), was(...args));
};
for (const name of ['spawn', 'spawnSync', 'exec', 'execSync', 'execFile', 'execFileSync', 'fork'])
  replace(require('child_process'), name);
for (const name of ['writeFile', 'writeFileSync', 'appendFile', 'appendFileSync', 'createWriteStream', 'mkdirSync', 'renameSync'])
  replace(fs, name);
const open = fs.openSync;
fs.openSync = (file, flags, ...more) => {
  const { O_WRONLY, O_RDWR, O_CREAT } = fs.constants;
  const isToRead = typeof flags === 'number' ? (flags & (O_WRONLY | O_RDWR | O_CREAT)) === 0 : flags === 'r';
  if (!isToRead) told('openSync ' + flags);
  return open(file, flags, ...more);
};
`;

let home: string;
let state: string;
let closing: (() => void)[];

beforeEach(() => {
  home = fs.realpathSync.native(
    fs.mkdtempSync(path.join(os.tmpdir(), 'Hook tests-'))
  );
  state = path.join(home, '.m-control', 'state-dev');
  fs.mkdirSync(state, { recursive: true });
  fs.writeFileSync(path.join(home, 'trap.js'), TRAP);
  closing = [];
});
afterEach(() => {
  for (const close of closing) close();
  fs.rmSync(home, { recursive: true, force: true, maxRetries: 10 });
});

interface Run {
  status: number | null;
  stdout: string;
  stderr: string;
  ms: number;
}
/** Runs the program as an agent does, and sees what it says and what it does. */
function hook(
  input: string | Buffer | object = payload,
  {
    args = ['claude'],
    env = {},
  }: { args?: string[]; env?: NodeJS.ProcessEnv } = {}
): Promise<Run> {
  const trap = path.join(home, 'trap.txt');
  const own = Object.fromEntries(
    Object.entries(process.env).filter(
      ([key]) => !/^(M_CONTROL|GROK|CURSOR|NODE_OPTIONS)/i.test(key)
    )
  );
  return new Promise((resolve, reject) => {
    const started = performance.now();
    const child = spawn(
      process.execPath,
      ['--require', path.join(home, 'trap.js'), PROGRAM, ...args],
      {
        cwd: home,
        env: {
          ...own,
          HOME: home,
          USERPROFILE: home,
          TRAP_FILE: trap,
          ...env,
        },
        windowsHide: true,
        // One that hangs for good fails its test, and not the whole file.
        timeout: 10_000,
        killSignal: 'SIGKILL',
      }
    );
    let [stdout, stderr] = ['', ''];
    child.stdout.on('data', (chunk) => (stdout += chunk));
    child.stderr.on('data', (chunk) => (stderr += chunk));
    // It may end before it has read all.
    child.stdin.on('error', () => undefined);
    child.on('error', reject);
    child.on('close', (status) => {
      const did = fs.existsSync(trap) ? fs.readFileSync(trap, 'utf-8') : '';
      if (did !== '') reject(new Error(`A hook may not do this: ${did}`));
      resolve({ status, stdout, stderr, ms: performance.now() - started });
    });
    child.stdin.end(
      typeof input === 'string' || Buffer.isBuffer(input)
        ? input
        : JSON.stringify(input)
    );
  });
}
const silent = { status: 0, stdout: '', stderr: '' };

/** Whoever has the port: what came, whole, and how it is answered. */
async function onPort(
  answer: (response: http.ServerResponse) => void = (response) =>
    response.end('{"taken":true}')
) {
  const got: { head: string; body: string }[] = [];
  let connections = 0;
  const server = http.createServer((request, response) => {
    let body = '';
    request.on('data', (chunk) => (body += chunk));
    request.on('end', () => {
      const { method, url, rawHeaders } = request;
      got.push({ head: [method, url, ...rawHeaders].join(' '), body });
      answer(response);
    });
  });
  server.on('connection', () => (connections += 1));
  await new Promise<void>((resolve) =>
    server.listen(0, '127.0.0.1', () => resolve())
  );
  closing.push(() => {
    server.closeAllConnections();
    server.close();
  });
  const { port } = server.address() as net.AddressInfo;
  return {
    port,
    got,
    get connections() {
      return connections;
    },
  };
}

/** Whoever has the channel. `answer` gives the line, or null to say nothing. */
async function onChannel(
  answer: (question: string) => string | null,
  folder = state
) {
  const questions: string[] = [];
  const server = net.createServer((socket) => {
    socket.on('error', () => undefined);
    socket.on('data', (chunk) => {
      questions.push(String(chunk));
      const line = answer(String(chunk));
      if (line !== null) socket.end(line);
    });
    closing.push(() => socket.destroy());
  });
  const channel = openHubChannel(folder);
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(channel.address, resolve);
  });
  closing.push(() => {
    server.close();
    channel.close();
  });
  return questions;
}
const writeRecord = (folder = state, proof: unknown = PROOF) =>
  fs.writeFileSync(hubRecordFile(folder), JSON.stringify({ pid: 1, proof }));
const line = (content: object) => `${JSON.stringify(content)}\n`;

/** A hub, as far as the program can tell. */
async function aHub(
  { folder = state, ...more }: { folder?: string; port?: number } = {},
  answer?: Parameters<typeof onPort>[0]
) {
  const place = await onPort(answer);
  writeRecord(folder);
  const questions = await onChannel(
    () =>
      line({ hook: CREDENTIAL, port: more.port ?? place.port, proof: PROOF }),
    folder
  );
  return Object.assign(place, { questions });
}

describe('with a hub', () => {
  it('reports the event with the credential of the channel, and nothing else of the payload', async () => {
    const hub = await aHub();
    expect(await hook()).toMatchObject(silent);
    expect(hub.questions).toEqual(['{"command":"hook"}\n']);
    expect(hub.got).toHaveLength(1);
    const [{ head, body }] = hub.got;
    expect(head).toMatch(/^POST \/api\/hook-event /);
    expect(head).toContain(`Bearer ${CREDENTIAL}`);
    expect(head).toContain(`127.0.0.1:${hub.port}`);
    expect(HookEvent.parse(JSON.parse(body))).toEqual({
      harness: 'claude',
      event: 'PermissionRequest',
      sessionId: 'a-session',
      kind: null,
    });
    expect(head + body).not.toContain(MARK);
  });

  it('finds the channel for the folder of the variable, however that is spelled', async () => {
    const folder = path.join(home, 'Other');
    fs.mkdirSync(folder);
    const hub = await aHub({ folder });
    const spelled =
      process.platform === 'win32' ? folder.toUpperCase() : folder;
    for (const M_CONTROL_STATE_DIR of ['Other', `${spelled}${path.sep}`])
      await hook(payload, { env: { M_CONTROL_STATE_DIR } });
    expect(hub.got).toHaveLength(2);
  });

  it('sends nothing for what is no event of this agent', async () => {
    const hub = await aHub();
    for (const [input, more] of [
      ['not JSON'],
      [{ ...payload, hook_event_name: `${MARK} does it` }],
      [{ ...payload, cursor_version: '3.0' }],
      [payload, { env: { GROK_SESSION_ID: 'x' } }],
      [payload, { args: ['codex'] }],
      [payload, { args: [] }],
    ] as Parameters<typeof hook>[])
      expect(await hook(input, more)).toMatchObject(silent);
    expect(hub.questions).toEqual([]);
    expect(hub.connections).toBe(0);
  });

  it('reads up to a megabyte, and sends nothing with more', async () => {
    const hub = await aHub();
    const size = 1024 * 1024;
    const of = (bytes: number) => {
      const text = JSON.stringify({ ...payload, prompt: '' });
      return text.replace('"prompt":""', () => {
        const rest = 'x'.repeat(bytes - text.length);
        return `"prompt":"${rest}"`;
      });
    };
    expect(await hook(of(size))).toMatchObject(silent);
    expect(hub.got).toHaveLength(1);
    expect(await hook(of(size + 1))).toMatchObject(silent);
    expect(await hook(of(20 * size))).toMatchObject(silent);
    expect(hub.got).toHaveLength(1);
  });

  it('goes through no proxy of the environment: it would get the credential', async () => {
    const hub = await aHub();
    const proxy = await onPort();
    const address = `http://127.0.0.1:${proxy.port}`;
    await hook(payload, {
      env: {
        NODE_USE_ENV_PROXY: '1',
        HTTP_PROXY: address,
        http_proxy: address,
        NO_PROXY: '',
        no_proxy: '',
      },
    });
    expect(hub.got).toHaveLength(1);
    expect(proxy.connections).toBe(0);
  });

  it('is not told when the hub says no', async () => {
    const hub = await aHub({}, (response) => {
      response.writeHead(400);
      response.end('{"code":"INVALID_REQUEST","message":"x"}');
    });
    expect(await hook()).toMatchObject(silent);
    expect(hub.got).toHaveLength(1);
  });
});

describe('with somebody else in the place of the hub', () => {
  it.each<[string, unknown, (port: number) => object | string]>([
    ['no proof', PROOF, (port) => ({ hook: CREDENTIAL, port })],
    [
      'another proof',
      PROOF,
      (port) => ({ hook: CREDENTIAL, port, proof: 'x' }),
    ],
    [
      'an empty one, like the record',
      '',
      (port) => ({ hook: CREDENTIAL, port, proof: '' }),
    ],
    [
      'none, like a record of before the proof',
      undefined,
      (port) => ({ hook: CREDENTIAL, port }),
    ],
    ['no object', PROOF, () => 'null\n'],
    ['no JSON', PROOF, () => 'x\n'],
    ['a text without an end', PROOF, () => 'x'.repeat(100_000)],
  ])('that has %s, no port gets a connection', async (_what, proof, answer) => {
    const place = await onPort();
    writeRecord(state, proof);
    await onChannel(() => {
      const given = answer(place.port);
      return typeof given === 'string' ? given : line(given);
    });
    expect(await hook()).toMatchObject(silent);
    expect(place.connections).toBe(0);
  });

  it('that has the channel and no record is there, nobody is asked', async () => {
    const place = await onPort();
    const questions = await onChannel(() =>
      line({ hook: CREDENTIAL, port: place.port, proof: PROOF })
    );
    expect(await hook()).toMatchObject(silent);
    expect(questions).toEqual([]);
    expect(place.connections).toBe(0);
  });

  it.each([
    ['no credential', {}],
    ['one that is no text', { hook: 7 }],
    ['an empty one', { hook: '' }],
    ['one with the end of a line in it', { hook: `a\r\nb: c` }],
    ['no port', { hook: CREDENTIAL, port: undefined }],
  ])('that has the proof and %s gets no connection', async (_what, change) => {
    const place = await onPort();
    writeRecord();
    await onChannel(() => line({ port: place.port, proof: PROOF, ...change }));
    expect(await hook()).toMatchObject(silent);
    expect(place.connections).toBe(0);
  });

  it('is the hub of a version from before hooks: nothing is sent', async () => {
    writeRecord();
    const questions = await onChannel(() =>
      line({ error: 'UNKNOWN_COMMAND', proof: PROOF })
    );
    expect(await hook()).toMatchObject(silent);
    expect(questions).toHaveLength(1);
  });
});

describe('with something else in the place of its record', () => {
  const record = () => hubRecordFile(state);
  it.each<[string, boolean, () => void]>([
    ['a folder', true, () => fs.mkdirSync(record())],
    [
      'a file without an end to speak of',
      true,
      () => {
        // It takes no room on the disk.
        const file = fs.openSync(record(), 'w');
        fs.ftruncateSync(file, 3 * 1024 ** 3);
        fs.closeSync(file);
      },
    ],
    [
      'the record, and a megabyte behind it',
      true,
      () => {
        writeRecord();
        fs.appendFileSync(record(), ' '.repeat(1024 * 1024));
      },
    ],
    [
      'a pipe into which nobody writes',
      false,
      () => execFileSync('mkfifo', [record()]),
    ],
    [
      'a link to what never ends',
      false,
      () => fs.symlinkSync('/dev/zero', record()),
    ],
    [
      'a link to a pipe',
      false,
      () => {
        execFileSync('mkfifo', [path.join(home, 'pipe')]);
        fs.symlinkSync(path.join(home, 'pipe'), record());
      },
    ],
  ])(
    '%s: nobody is asked, and nothing waits',
    async (_what, isAnywhere, put) => {
      if (!isAnywhere && process.platform === 'win32') return;
      const place = await onPort();
      const questions = await onChannel(() =>
        line({ hook: CREDENTIAL, port: place.port, proof: PROOF })
      );
      put();
      const run = await hook();
      expect(run).toMatchObject(silent);
      // A slow start of Node is no reason. One that waits takes its whole second, or ten.
      expect(run.ms).toBeLessThan(1900);
      expect(questions).toEqual([]);
      expect(place.connections).toBe(0);
    }
  );
});

describe('the time that it takes', () => {
  /** The fastest of some runs, so that a busy machine does not count. */
  const fastest = async (act: () => Promise<Run>) => {
    const runs: Run[] = [];
    for (let n = 0; n < 5; n++) runs.push(await act());
    for (const run of runs) expect(run).toMatchObject(silent);
    return Math.min(...runs.map(({ ms }) => ms));
  };
  /** Node, and nothing of the program. */
  const start = () => fastest(() => hook(payload, { args: [] }));

  it('is that of Node when no hub runs, also after one that was killed', async () => {
    const least = await start();
    expect((await fastest(hook)) - least).toBeLessThan(200);
    writeRecord();
    // A killed hub leaves the file of its channel too.
    if (process.platform !== 'win32')
      fs.writeFileSync(path.join(state, 'hub.sock'), '');
    expect((await fastest(hook)) - least).toBeLessThan(200);
  });

  it('is that of Node when somebody sends more than a hub would', async () => {
    const least = await start();
    writeRecord();
    const server = net.createServer((socket) => {
      socket.on('error', () => undefined);
      // And stays.
      socket.write('x'.repeat(5000));
      closing.push(() => socket.destroy());
    });
    const channel = openHubChannel(state);
    await new Promise<void>((resolve) =>
      server.listen(channel.address, resolve)
    );
    closing.push(() => {
      server.close();
      channel.close();
    });
    expect((await fastest(hook)) - least).toBeLessThan(200);
  });

  it.each(['on the channel', 'on its port', 'on both'])(
    'is less than a second on top of that when the hub says nothing %s',
    async (where) => {
      const least = await start();
      const place = await onPort(
        where === 'on the channel' ? undefined : () => undefined
      );
      writeRecord();
      await onChannel(() =>
        where === 'on its port'
          ? line({ hook: CREDENTIAL, port: place.port, proof: PROOF })
          : null
      );
      expect((await fastest(hook)) - least).toBeLessThan(1000);
    }
  );

  it('is a second on top of that when the agent never ends its input', async () => {
    const least = await start();
    const runs: number[] = [];
    for (let n = 0; n < 3; n++) {
      const started = performance.now();
      const child = spawn(process.execPath, [PROGRAM, 'claude'], {
        env: { ...process.env, HOME: home, USERPROFILE: home },
        stdio: ['pipe', 'ignore', 'ignore'],
        windowsHide: true,
        timeout: 10_000,
      });
      child.stdin.write('{');
      expect(await new Promise((done) => child.on('exit', done))).toBe(0);
      runs.push(performance.now() - started);
    }
    expect(Math.min(...runs) - least).toBeLessThan(1300);
  });
});
