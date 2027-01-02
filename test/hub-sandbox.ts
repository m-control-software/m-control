import { spawn, spawnSync } from 'child_process';
import { randomUUID } from 'crypto';
import * as fs from 'fs';
import * as http from 'http';
import * as os from 'os';
import * as path from 'path';
import ts from 'typescript';
import { afterAll, beforeAll, onTestFinished, type TestContext } from 'vitest';
import {
  HubAnswer,
  HubStatus,
  askHub,
  askHubForSecret,
  hubRecordFile,
  hubStderrFile,
  isHubProcess,
  readHubRecord,
} from '@m-control/core';

/**
 * What the hub-*.int.test.ts files share: real processes of `mctl` and of the hub, made from
 * the sources, so that no build is needed first. scripts/smoke.mjs does the same with the
 * real bundles.
 *
 * Every test has a home of its own and lets the system choose the port, so tests, checkouts
 * and CI jobs can run at once. Every wait has a limit and says what it waited for. When a
 * test ends, also when it fails, its hubs are ended.
 */

const REPO_ROOT = path.resolve(__dirname, '..');
export const WINDOWS = process.platform === 'win32';
/** For one command. Far more than any needs. */
const COMMAND_MS = 40_000;

let base: string;

const sourcesOf = (dir: string) =>
  fs
    .readdirSync(path.join(REPO_ROOT, dir), {
      recursive: true,
      encoding: 'utf-8',
    })
    .filter((file) => file.endsWith('.ts') && !file.endsWith('.test.ts'));

/** Compiles the files of a folder to CommonJS, one by one and without checking types. */
export function compile(from: string, to: string): void {
  for (const file of sourcesOf(from)) {
    const source = fs.readFileSync(path.join(REPO_ROOT, from, file), 'utf-8');
    const { outputText } = ts.transpileModule(source, {
      fileName: file,
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    });
    const target = path.join(to, file.replace(/\.ts$/, '.js'));
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, outputText);
  }
}

const COPIES = ['one', 'two'];
/** What the build of the dashboard leaves, in small. */
const DASHBOARD = {
  'browser/index.html':
    '<title>m-control</title><meta content="%M_CONTROL_VERSION%"><meta name="m-control-demo" content="%M_CONTROL_DEMO%"><script src="main.js"></script>',
  'browser/main.js': 'the script',
  '3rdpartylicenses.txt': 'MIT',
};
const RM = { recursive: true, force: true, maxRetries: 10 };

/** Two checkouts in one folder, with what both need in a node_modules above them. */
export function useHubBuild(): void {
  beforeAll(() => {
    base = fs.realpathSync.native(
      fs.mkdtempSync(path.join(os.tmpdir(), 'hub tests-'))
    );
    const modules = path.join(base, 'node_modules');
    for (const name of ['core', 'contracts', 'agents']) {
      const dir = path.join(modules, '@m-control', name);
      compile(`packages/${name}/src`, dir);
      fs.writeFileSync(path.join(dir, 'package.json'), '{"main":"index.js"}');
    }
    fs.mkdirSync(path.join(modules, '@hono'));
    for (const name of ['hono', 'zod', 'ws', '@hono/node-server']) {
      fs.symlinkSync(
        fs.realpathSync(path.join(REPO_ROOT, 'apps/hub/node_modules', name)),
        path.join(modules, name),
        'junction'
      );
    }
    for (const copy of COPIES) {
      const root = path.join(base, copy);
      compile('apps/mctl/src', path.join(root, 'apps/mctl/dist'));
      compile('apps/hub/src', path.join(root, 'apps/hub/src'));
      compile('apps/hub/test', path.join(root, 'apps/hub/test'));
      fs.writeFileSync(path.join(root, 'package.json'), '{"version":"1.2.3"}');
      const bundle = path.join(root, 'apps/hub/dist/bundle');
      fs.mkdirSync(bundle, { recursive: true });
      fs.writeFileSync(
        path.join(bundle, 'index.js'),
        `require('../../test/trial-hub.js');`
      );
      fs.cpSync(
        path.join(REPO_ROOT, 'apps/hook/report.js'),
        path.join(root, 'apps/hook/report.js')
      );
      for (const [name, content] of Object.entries(DASHBOARD)) {
        const file = path.join(root, 'apps/dashboard/dist', name);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, content);
      }
      const copyPage = path.join(REPO_ROOT, 'scripts/copy-page.mjs');
      const { status, stderr } = spawnSync(
        process.execPath,
        [copyPage, `--root=${root}`],
        { encoding: 'utf-8' }
      );
      if (status !== 0) throw new Error(`copy-page.mjs failed: ${stderr}`);
      const mctl = path.join(root, 'apps/mctl/dist/bundle');
      fs.mkdirSync(mctl);
      fs.writeFileSync(path.join(mctl, 'index.js'), `require('../index.js');`);
    }
  }, 60_000);

  afterAll(() => {
    // rmSync removes a link, never what it leads to.
    fs.rmSync(base, { recursive: true, force: true, maxRetries: 10 });
  });
}

export interface Result {
  status: number | null;
  stdout: string;
  stderr: string;
  ms: number;
}

/** Runs Node until its output is closed, which is later than its end if somebody holds it. */
export function runNode(
  args: string[],
  options: { cwd: string; env: NodeJS.ProcessEnv }
): Promise<Result> {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const child = spawn(process.execPath, args, {
      ...options,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    let exited = 'has not ended';
    child.stdout.on('data', (chunk) => (stdout += chunk));
    child.stderr.on('data', (chunk) => (stderr += chunk));
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      child.stdout.destroy();
      child.stderr.destroy();
      reject(
        new Error(
          `node ${args.join(' ')}: after ${COMMAND_MS / 1000} s its output was still open, and it ${exited}.\n${stdout}${stderr}`
        )
      );
    }, COMMAND_MS);
    child.on('exit', (code) => (exited = `had ended with ${code}`));
    child.on('error', reject);
    child.on('close', (status) => {
      clearTimeout(timer);
      // Every word on stderr is for the user, so none of it may be one of Node.
      if (/^\(node:\d+\) /m.test(stderr))
        reject(new Error(`node ${args.join(' ')}: Node warns:\n${stderr}`));
      resolve({ status, stdout, stderr, ms: Date.now() - started });
    });
  });
}

/** Waits until `check` gives something. */
export async function until<T>(
  what: string,
  check: () => T | undefined | false | Promise<T | undefined | false>,
  limitMs = 15_000
): Promise<T> {
  const end = Date.now() + limitMs;
  for (;;) {
    const result = await check();
    if (result) return result;
    if (Date.now() > end) {
      throw new Error(`Waited ${limitMs / 1000} s in vain until ${what}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}

/**
 * False for a process that has ended, also when nobody has asked for its exit code yet. True
 * can also mean that its id belongs to another process now: for a hub, use isHubAlive().
 */
export function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
  } catch {
    return false;
  }
  if (process.platform !== 'linux') return true;
  try {
    // The state comes after the name, which is in brackets.
    return !/\) [ZX] /.test(fs.readFileSync(`/proc/${pid}/stat`, 'utf-8'));
  } catch {
    return false;
  }
}

/**
 * False when this hub has ended. Both are needed. Windows gives the id of a process that has
 * ended to another one at once, seen ten times in 80 rounds, so the hub has to prove itself.
 * And it keeps the names of a process for a moment after its end.
 */
export const isHubAlive = async (stateDir: string, pid: number) =>
  isAlive(pid) && (await isHubProcess(stateDir, pid));

/** Ends a hub as a crash does: nothing of it can clean up. */
export async function end(stateDir: string, pid: number): Promise<void> {
  try {
    process.kill(pid, 'SIGKILL');
  } catch (err) {
    // Windows keeps the names of a process for a moment after its end.
    if ((err as NodeJS.ErrnoException).code !== 'ESRCH') throw err;
  }
  await until(
    `hub ${pid} has ended`,
    async () => !(await isHubAlive(stateDir, pid))
  );
}

export type Box = ReturnType<typeof newBox>;

/**
 * A home for one test. Its hubs end with the test. A test that runs next to others has to
 * give the `onTestFinished` of its own context: the global one can belong to another test.
 */
export function newBox(
  whenDone: TestContext['onTestFinished'] = onTestFinished,
  { installed = false } = {}
) {
  const home = fs.mkdtempSync(path.join(base, 'home-'));
  const work = path.join(home, 'work');
  fs.mkdirSync(work);
  const inHome = (...parts: string[]) =>
    path.join(home, '.m-control', ...parts);
  const state = inHome(installed ? 'state' : 'state-dev');
  const env: NodeJS.ProcessEnv = {
    ...Object.fromEntries(
      // With the second one, a hub would read the real sessions of whoever runs the tests.
      Object.entries(process.env).filter(
        ([key]) => !/^(M_CONTROL_.*|CLAUDE_CONFIG_DIR)$/i.test(key)
      )
    ),
    HOME: home,
    USERPROFILE: home,
    M_CONTROL_HUB_PORT: '0',
    M_CONTROL_DEMO_PORT: '0',
  };
  /** Every folder that a hub of this test can have. */
  const states = new Set<string>();
  const demoOf = (folder: string) => path.join(folder, 'demo');
  const mayHaveHub = (folder: string) => states.add(folder).add(demoOf(folder));
  mayHaveHub(inHome('state'));
  mayHaveHub(inHome('state-dev'));
  /** Hubs that a test has seen. It can delete what else would name them. */
  const known = new Set<number>();

  const inState = (...parts: string[]) => path.join(state, ...parts);
  const logLines = (from = state): Record<string, unknown>[] => {
    const file = path.join(from, 'logs', 'hub.log');
    // A test can put something else in its place.
    if (!fs.statSync(file, { throwIfNoEntry: false })?.isFile()) return [];
    return fs
      .readFileSync(file, 'utf-8')
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line));
  };
  const rootOf = (copy: string) => path.join(base, copy);

  /** Runs the mctl of a checkout. In a box with installed versions, `copy` has to name one. */
  const mctl = (
    args: string[],
    {
      copy = installed ? undefined : 'one',
      extra = {} as NodeJS.ProcessEnv,
    } = {}
  ) => {
    if (extra.M_CONTROL_STATE_DIR) {
      mayHaveHub(path.resolve(work, extra.M_CONTROL_STATE_DIR));
    }
    const script = copy
      ? path.join(rootOf(copy), 'apps/mctl/dist/index.js')
      : inHome('mctl.js');
    return runNode([script, ...args], { cwd: work, env: { ...env, ...extra } });
  };

  async function status(): Promise<HubStatus | undefined> {
    const answer = await askHub(state, 'status');
    return answer.outcome === 'answered' ? answer.status : undefined;
  }

  async function started(extra: NodeJS.ProcessEnv = {}): Promise<HubStatus> {
    const result = await mctl(['hub', 'start'], { extra });
    const answer = await askHub(state, 'status');
    if (
      result.status !== 0 ||
      answer.outcome !== 'answered' ||
      answer.status.phase !== 'running'
    ) {
      throw new Error(
        `'hub start' ended with ${result.status}, and the hub does not run.\n` +
          `${result.stdout}${result.stderr}\n${await whatIsKnown(answer)}`
      );
    }
    known.add(answer.status.pid);
    return answer.status;
  }

  /** For the message of a test that has lost its hub. */
  async function whatIsKnown(answer: HubAnswer): Promise<string> {
    const record = readHubRecord(state);
    const lives = record && (await isHubAlive(state, record.pid));
    const stderrFile = hubStderrFile(state);
    return [
      `Asked at once: ${JSON.stringify(answer)}`,
      `Asked again:   ${JSON.stringify(await askHub(state, 'status'))}`,
      `Record:        ${JSON.stringify(record)}, its process ${lives ? 'lives' : 'has ended'}`,
      `Now:           ${new Date().toISOString()}`,
      `Log:           ${logLines()
        .map((line) => `\n  ${JSON.stringify(line)}`)
        .join('')}`,
      `Its stderr:    ${fs.existsSync(stderrFile) ? fs.readFileSync(stderrFile, 'utf-8') : 'none'}`,
    ].join('\n');
  }

  whenDone(async () => {
    for (const folder of states) {
      const pids = [
        ...known,
        readHubRecord(folder)?.pid,
        ...logLines(folder).map((line) => line.pid as number | undefined),
      ];
      for (const pid of new Set(pids)) {
        // Only one that proves to be a hub of this folder.
        if (!pid || !(await isHubProcess(folder, pid))) continue;
        await end(folder, pid);
      }
    }
    // Not rmSync: while that tries again, nothing else in this process runs, up to 6.6 s on
    // Windows. The other tests of the file ask their hubs meanwhile.
    await fs.promises.rm(home, RM);
  }, 60_000);

  return {
    /** The state folder of its demo hub. */
    demo: demoOf(state),
    env,
    home,
    inHome,
    inState,
    logLines,
    mctl,
    rootOf,
    started,
    state,
    status,
    work,
  };
}

/**
 * A home with installed versions, the first of them current and the second the previous one:
 * what an install leaves, without the time that one takes. The launchers and after-switch.js are
 * the real ones, and the hub is the one of the tests. The versions in `withoutHub` are
 * from before there was a hub: after-switch.js does nothing about it, and mctl does not know it.
 */
export function newInstalledBox(
  whenDone: TestContext['onTestFinished'],
  versions: [current: string, previous: string],
  { withoutHub = [] as string[] } = {}
) {
  const box = newBox(whenDone, { installed: true });
  const launcher = path.join(REPO_ROOT, 'scripts', 'launcher');
  for (const version of versions) {
    const root = box.inHome('app', version);
    fs.cpSync(box.rootOf('one'), root, { recursive: true });
    fs.writeFileSync(
      path.join(root, 'install.json'),
      JSON.stringify({ version })
    );
    if (withoutHub.includes(version)) {
      fs.rmSync(path.join(root, 'apps/hub'), RM);
      fs.writeFileSync(
        path.join(root, 'apps/mctl/dist/bundle/index.js'),
        `console.error('Unknown command: ' + process.argv[2]); process.exit(1);`
      );
    } else
      for (const name of ['after-switch.js', 'window.js'])
        fs.copyFileSync(path.join(launcher, name), path.join(root, name));
  }
  fs.copyFileSync(
    path.join(launcher, 'launch.js'),
    box.inHome('app', 'launch.js')
  );
  fs.copyFileSync(path.join(launcher, 'mctl.js'), box.inHome('mctl.js'));
  const file = box.inHome('app', 'current.json');
  const [current, previous] = versions;
  fs.writeFileSync(file, JSON.stringify({ current, previous }));

  return {
    ...box,
    current: () => JSON.parse(fs.readFileSync(file, 'utf-8')).current,
    /** What the installer does at its end, and a rollback too. */
    afterSwitch: (extra: NodeJS.ProcessEnv = {}) =>
      runNode(
        [
          box.inHome(
            'app',
            JSON.parse(fs.readFileSync(file, 'utf-8')).current,
            'after-switch.js'
          ),
        ],
        { cwd: box.work, env: { ...box.env, ...extra } }
      ),
  };
}

interface StrangerOptions {
  /** What it says to every question, as JSON. undefined: nothing at all. */
  answer?: unknown;
  /** What it has: the channel, the lock, and the name of a process that it did not start. */
  has?: ('channel' | 'lock' | `process-${number}`)[];
}

/**
 * A program that takes the names of the hub while none runs. It has the same account as the
 * test: once a program has a name, `mctl` cannot see whose it is. On Linux it can, by the
 * open files of the processes: use `foreign` then, as the environment of `mctl`.
 */
export async function stranger(
  box: Pick<Box, 'state' | 'work' | 'env'>,
  whenDone: TestContext['onTestFinished'],
  { answer, has = ['channel', 'lock'] }: StrangerOptions = {}
) {
  fs.mkdirSync(box.state, { recursive: true });
  const script = `
    const core = require('@m-control/core'), net = require('net');
    const [state, has, answer] = process.argv.slice(1).map((text) => JSON.parse(text));
    let open = has.length;
    for (const what of has) {
      const name = what === 'channel' ? core.openHubChannel(state).address
        : what === 'lock' ? core.hubLockName(state)
        : core.hubProcessName(state, Number(what.slice('process-'.length)));
      net.createServer((socket) => {
        socket.on('error', () => undefined);
        socket.on('data', (data) => {
          console.log(what + ' ' + String(data).trim());
          if (what === 'channel' && answer) socket.end(JSON.stringify(answer.value) + '\\n');
        });
      }).listen(name, () => --open || console.log('ready'));
    }
    setTimeout(() => process.exit(), 90000);`;
  const given = answer === undefined ? null : { value: answer };
  const child = spawn(
    process.execPath,
    ['-e', script, ...[box.state, has, given].map((x) => JSON.stringify(x))],
    { cwd: base, stdio: ['ignore', 'pipe', 'inherit'] }
  );
  const ended = new Promise((resolve) => child.once('exit', resolve));
  /** As when its user signs out. */
  const leave = async () => {
    child.kill('SIGKILL');
    await ended;
  };
  whenDone(leave);
  let seen = '';
  child.stdout.on('data', (chunk) => (seen += chunk));
  await until('the stranger has the names', () => seen.includes('ready'));
  const pid = child.pid as number;
  // As for a process of another user, whose open files nobody can see.
  const trap = path.join(box.work, `not-mine-${pid}.js`);
  fs.writeFileSync(
    trap,
    `const fs = require('fs'), { readdirSync } = fs;
     fs.readdirSync = (folder, ...rest) => {
       if (folder === '/proc/${pid}/fd') throw Object.assign(new Error('EACCES'), { code: 'EACCES' });
       return readdirSync(folder, ...rest);
     };`
  );
  return {
    pid,
    foreign: { NODE_OPTIONS: `--require "${trap.replaceAll('\\', '/')}"` },
    /** Each command that it was sent. */
    asked: () => [...seen.matchAll(/"command":"([^"]+)"/g)].map(([, c]) => c),
    lives: () => isAlive(pid),
    leave,
  };
}

/** A process of the user that is no hub, and has to live on. */
export function bystander(whenDone: TestContext['onTestFinished']): {
  pid: number;
  lives: () => boolean;
} {
  const child = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 9e4)'], {
    stdio: 'ignore',
  });
  whenDone(() => void child.kill('SIGKILL'));
  const pid = child.pid as number;
  return { pid, lives: () => isAlive(pid) };
}

/** Writes the record of a hub, whether or not there ever was one. */
export function writeRecord(
  box: Pick<Box, 'state'>,
  record: { pid: number; proof?: unknown }
): void {
  fs.mkdirSync(box.state, { recursive: true });
  const content = { version: '1.2.3-dev', root: 'x', since: 'x', ...record };
  fs.writeFileSync(hubRecordFile(box.state), JSON.stringify(content));
}

/** On Linux: every process that works in the state folder, as only a hub does. */
export const hubsIn = (box: Box): number[] =>
  fs
    .readdirSync('/proc')
    .filter((name) => /^\d+$/.test(name))
    .filter((name) => {
      try {
        return fs.readlinkSync(`/proc/${name}/cwd`) === box.state;
      } catch {
        return false;
      }
    })
    .map(Number);

interface Asked {
  agent?: http.Agent;
  limitMs?: number;
  credential?: string;
  /** Makes it a POST. */
  body?: object;
}

/** One request. It says after `limitMs` that no answer came. */
export function get(
  port: number | null,
  route: string,
  { agent, limitMs = 10_000, credential, body: content }: Asked = {}
): Promise<{ status: number | undefined; body: string }> {
  return new Promise((resolve, reject) => {
    const request = http.request(
      {
        host: '127.0.0.1',
        port,
        path: route,
        agent,
        method: content ? 'POST' : 'GET',
        headers: {
          ...(credential && { authorization: `Bearer ${credential}` }),
          ...(content && { 'content-type': 'application/json' }),
        },
      },
      (response) => {
        let body = '';
        response.on('data', (chunk) => (body += chunk));
        response.on('end', () => {
          clearTimeout(timer);
          resolve({ status: response.statusCode, body });
        });
        response.on('error', reject);
      }
    );
    const timer = setTimeout(
      () => request.destroy(new Error(`${route}: no answer in ${limitMs} ms`)),
      limitMs
    );
    request.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    request.end(content && JSON.stringify(content));
  });
}

/** What the hub of a state folder hands out over its channel. */
export async function secretOf(
  stateDir: string,
  what: 'credential' | 'code'
): Promise<string> {
  const answer = await askHubForSecret(stateDir, what);
  if (answer.outcome !== 'answered')
    throw new Error(`No ${what}: ${JSON.stringify(answer)}`);
  return answer.secret[what];
}

/** The credential of a browser that has just signed in. */
export async function signIn(
  stateDir: string,
  port: number | null
): Promise<string> {
  const code = await secretOf(stateDir, 'code');
  const { status, body } = await get(port, '/api/sign-in', { body: { code } });
  if (status !== 200) throw new Error(`The sign-in ended with ${status}`);
  return JSON.parse(body).credential;
}

/** The status of a request that needs `approve`, which only a browser has. */
export async function approve(
  port: number | null,
  credential?: string
): Promise<number | undefined> {
  const body = { idempotencyKey: randomUUID() };
  const answer = await get(port, '/api/test/approve', { credential, body });
  return answer.status;
}

/**
 * Makes the hub crash, and waits until it is gone. When it is told to, and not some time after
 * its start: started() asks it first. Its answer can be lost on the way, so nobody waits for that.
 * If the request itself did not get there, the hub lives on, and this fails and says so.
 */
export async function crash(
  { state }: Pick<Box, 'state'>,
  { port, pid }: HubStatus
): Promise<void> {
  let answer = 'an answer';
  await get(port, '/api/test/crash').catch((err) => (answer = String(err)));
  await until(
    `hub ${pid} has crashed. The request ended with: ${answer}`,
    async () => !(await isHubAlive(state, pid))
  );
}

/** Makes the hub run in circles. It accepts connections, and answers nothing. */
export async function hang(box: Pick<Box, 'state' | 'status'>): Promise<void> {
  const { port } = (await box.status()) ?? { port: null };
  await get(port, '/api/test/hang');
  await until('the hub hangs', async () => {
    const answer = await askHub(box.state, 'status', { limitMs: 200 });
    return answer.outcome === 'silent';
  });
}
