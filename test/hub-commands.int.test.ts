import { spawn } from 'child_process';
import * as fs from 'fs';
import * as http from 'http';
import * as net from 'net';
import * as path from 'path';
import { describe, expect, it, onTestFinished } from 'vitest';
import { askHubForSecret, hubRecordFile } from '@m-control/core';
import { openStream } from '@m-control/test-support';
import {
  type Box,
  WINDOWS,
  approve,
  crash,
  get,
  hubsIn,
  isAlive,
  isHubAlive,
  newBox,
  runNode,
  secretOf,
  signIn,
  until,
  useHubBuild,
} from './hub-sandbox';

/** `mctl hub start|stop|status` with real processes (openspec/specs/cli and hub). */

useHubBuild();

const LIMIT = 120_000;

/** Every file below a folder, with its size and the time of its last change. */
const filesBelow = (folder: string) =>
  fs
    .readdirSync(folder, { recursive: true, encoding: 'utf-8' })
    .sort()
    .map((name) => {
      const { size, mtimeMs } = fs.lstatSync(path.join(folder, name));
      return `${name} ${size} ${mtimeMs}`;
    });

describe('mctl hub start', { timeout: LIMIT }, () => {
  it('returns when the hub answers, and lets the caller go on', async () => {
    const box = newBox();
    // Its output is read to the end here, and the hub lives on.
    const { status, stdout, stderr } = await box.mctl(['hub', 'start']);
    expect(status, stderr).toBe(0);
    expect(stderr).toBe('');
    const hub = await box.status();
    expect(hub).toMatchObject({
      phase: 'running',
      version: '1.2.3-dev',
      kind: 'checkout',
      root: box.rootOf('one'),
      logFault: null,
    });
    expect(stdout).toContain(`http://127.0.0.1:${hub?.port}`);
    const port = hub?.port as number;
    expect((await get(port, '/api/health')).status).toBe(200);

    // What mctl gets is the command line, and an agent that uses it approves nothing.
    expect(await approve(port)).toBe(401);
    const mine = await secretOf(box.state, 'credential');
    expect(await approve(port, mine)).toBe(403);
    const known = await get(port, '/api/none', { credential: mine });
    expect(known.status).toBe(404);
    expect(await approve(port, await signIn(box.state, port))).toBe(200);
    expect(isAlive(hub?.pid as number)).toBe(true);
    expect(box.logLines()).toMatchObject([
      // Which one it reads. The home of the test has none.
      { level: 'info', event: 'claude-folder', is: 'home' },
      {
        level: 'info',
        event: 'started',
        version: '1.2.3-dev',
        port: hub?.port,
      },
      { level: 'info', event: 'signed-in', device: expect.any(String) },
    ]);
  });

  it.runIf(process.platform === 'linux')(
    'gives the hub a session of its own, outside of the checkout',
    async () => {
      const box = newBox();
      const { pid } = await box.started();
      expect(fs.readlinkSync(`/proc/${pid}/cwd`)).toBe(box.state);
      const stat = fs.readFileSync(`/proc/${pid}/stat`, 'utf-8');
      const [, , , session] = stat.slice(stat.lastIndexOf(')') + 2).split(' ');
      expect(Number(session)).toBe(pid);
      expect(fs.statSync(box.inState('hub.sock')).mode & 0o777).toBe(0o600);
    }
  );

  it('a second time says that it runs already, and changes nothing', async () => {
    const box = newBox();
    const { pid } = await box.started();
    const again = await box.mctl(['hub', 'start']);
    expect(again).toMatchObject({ status: 0, stderr: '' });
    expect(again.stdout).toContain('runs already');
    expect((await box.status())?.pid).toBe(pid);
  });

  it('refuses when the hub of another checkout runs, and names it', async () => {
    const box = newBox();
    const { pid } = await box.started();
    const other = await box.mctl(['hub', 'start'], { copy: 'two' });
    expect(other.status).toBe(1);
    expect(other.stderr).toContain(box.rootOf('one'));
    expect(other.stderr).toContain('mctl hub stop');
    expect((await box.status())?.pid).toBe(pid);

    const seen = await box.mctl(['hub', 'status'], { copy: 'two' });
    expect(seen.status).toBe(0);
    expect(seen.stdout).toContain('not the hub of this mctl');
    // It stops the hub of its folder, whichever it is.
    expect((await box.mctl(['hub', 'stop'], { copy: 'two' })).status).toBe(0);
    expect(await isHubAlive(box.state, pid)).toBe(false);
  });

  it('names a port that is in use, and what to do', async () => {
    const box = newBox();
    const server = net.createServer();
    onTestFinished(() => void server.close());
    await new Promise<void>((resolve) =>
      server.listen(0, '127.0.0.1', resolve)
    );
    const port = String((server.address() as net.AddressInfo).port);
    const result = await box.mctl(['hub', 'start'], {
      extra: { M_CONTROL_HUB_PORT: port },
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(`Port ${port} is in use`);
    expect(result.stderr).toContain('M_CONTROL_HUB_PORT');
    // It never ran, so nothing has crashed.
    const after = await box.mctl(['hub', 'status']);
    expect(after.status).toBe(1);
    expect(after.stdout).not.toContain('did not stop cleanly');
  });

  it('does not start a second hub on the port of the first', async () => {
    const box = newBox();
    const { pid, port } = await box.started();
    const result = await box.mctl(['hub', 'start'], {
      extra: { M_CONTROL_STATE_DIR: 'other', M_CONTROL_HUB_PORT: `${port}` },
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(`Port ${port} is in use`);
    expect((await box.status())?.pid).toBe(pid);
  });

  it('refuses a port that is none', async () => {
    const box = newBox();
    const extra = { M_CONTROL_HUB_PORT: '80a' };
    const result = await box.mctl(['hub', 'start'], { extra });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('whole number from 0 to 65535');
  });

  it.each([
    ['cannot be loaded', 'loading', 'it cannot be loaded'],
    ['ends 100 ms after it began', 'early', 'exit code 7'],
    ['has a route without a scope', 'scopeless', 'The route forgotten'],
  ])('gives the reason when the hub %s', async (_what, fault, reason) => {
    const box = newBox();
    const extra = { TRIAL_FAULT: fault };
    const result = await box.mctl(['hub', 'start'], { extra });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(reason);
    // And only that: not what an earlier hub has said.
    const again = await box.mctl(['hub', 'start'], { extra });
    expect(again.stderr.split(reason)).toHaveLength(
      result.stderr.split(reason).length
    );
    expect(await box.status()).toBeUndefined();
    if (fault === 'loading') {
      const words = fs.readFileSync(
        box.inState('logs/hub.stderr.log'),
        'utf-8'
      );
      expect(words).toContain(reason);
    }
  });

  describe('when the hub ends without a word', () => {
    it('says where to look, and how to see more', async () => {
      const box = newBox();
      const extra = { TRIAL_FAULT: 'mute' };
      const { status, stderr } = await box.mctl(['hub', 'start'], { extra });
      expect(status).toBe(1);
      expect(stderr).toContain(box.inState('logs', 'hub.log'));
      expect(stderr).toContain(path.join('hub', 'dist', 'bundle', 'index.js'));
      expect(stderr).not.toContain('cannot be written');
      expect(fs.readdirSync(box.inState('logs'))).toEqual(['hub.stderr.log']);
    });

    it('names a disk that is full', async () => {
      const box = newBox();
      // Small files can still be made there, but nothing fits into them.
      const full = path.join(box.work, 'full.js');
      fs.writeFileSync(
        full,
        `const fs = require('fs');
         const { writeFileSync } = fs;
         fs.writeFileSync = (file, ...rest) => {
           writeFileSync(file, '');
           throw Object.assign(new Error('ENOSPC: no space left on device'), { code: 'ENOSPC' });
         };`
      );
      const { status, stderr } = await box.mctl(['hub', 'start'], {
        extra: {
          TRIAL_FAULT: 'mute',
          NODE_OPTIONS: `--require "${full.replaceAll('\\', '/')}"`,
        },
      });
      expect(status).toBe(1);
      expect(stderr).toContain('ENOSPC');
      expect(stderr).toContain(box.state);
      expect(fs.readdirSync(box.inState('logs'))).toEqual(['hub.stderr.log']);
    });
  });

  // Windows has no signals: there Ctrl+C can only be tried by hand.
  it.skipIf(WINDOWS).each(['SIGINT', 'SIGTERM', 'SIGHUP'] as const)(
    'that is cancelled with %s takes its hub along',
    async (signal) => {
      const box = newBox();
      const mctl = path.join(box.rootOf('one'), 'apps/mctl/dist/index.js');
      const child = spawn(process.execPath, [mctl, 'hub', 'start'], {
        env: { ...box.env, TRIAL_FAULT: 'never' },
        stdio: ['ignore', 'ignore', 'pipe'],
      });
      onTestFinished(() => void child.kill('SIGKILL'));
      let stderr = '';
      child.stderr.on('data', (chunk) => (stderr += chunk));
      const ended = new Promise((resolve) => child.once('close', resolve));
      const pid = await until('its hub is loading', () => hubsIn(box)[0]);
      onTestFinished(() => {
        // It has no name yet that it could prove itself with, but this says the same.
        if (hubsIn(box).includes(pid)) process.kill(pid, 'SIGKILL');
      });
      child.kill(signal);
      expect(await ended).toBe(1);
      expect(stderr).toContain('Cancelled');
      expect(isAlive(pid)).toBe(false);
      const after = await box.mctl(['hub', 'status']);
      expect(after.stdout).not.toContain('did not stop cleanly');
    }
  );

  // The first command stands still while its hub begins to run, so that it cannot know it.
  it.skipIf(WINDOWS)(
    'that is cancelled leaves a hub alone that another one has reported',
    async () => {
      const box = newBox();
      const gate = path.join(box.work, 'gate');
      const mctl = path.join(box.rootOf('one'), 'apps/mctl/dist/index.js');
      const first = spawn(process.execPath, [mctl, 'hub', 'start'], {
        env: { ...box.env, TRIAL_GATE: gate },
        stdio: ['ignore', 'pipe', 'inherit'],
      });
      onTestFinished(() => void first.kill('SIGKILL'));
      let stdout = '';
      first.stdout.on('data', (chunk) => (stdout += chunk));
      const ended = new Promise((resolve) => first.once('close', resolve));
      const pid = await until('its hub is loading', () => hubsIn(box)[0]);
      first.kill('SIGSTOP');
      fs.writeFileSync(gate, '');
      // Or the hub of the second command can be faster, when this one is still loading.
      await until(
        'its hub runs',
        async () => (await box.status())?.phase === 'running'
      );
      const second = await box.mctl(['hub', 'start']);
      expect(second.status, second.stderr).toBe(0);
      expect(second.stdout).toContain('runs already');

      first.kill('SIGINT');
      first.kill('SIGCONT');
      expect(await ended).toBe(0);
      expect(stdout).toContain('OK The hub runs');
      expect((await box.status())?.pid).toBe(pid);
    }
  );

  it('names a state folder that is a file', async () => {
    const box = newBox();
    fs.mkdirSync(path.dirname(box.state), { recursive: true });
    fs.writeFileSync(box.state, '');
    const result = await box.mctl(['hub', 'start']);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(box.state);
  });

  it('takes a relative state folder from where the user is', async () => {
    const box = newBox();
    const extra = { M_CONTROL_STATE_DIR: 'here' };
    expect((await box.mctl(['hub', 'start'], { extra })).status).toBe(0);
    expect(fs.existsSync(path.join(box.work, 'here', 'hub.json'))).toBe(true);
    expect(fs.existsSync(box.state)).toBe(false);
    expect((await box.mctl(['hub', 'stop'], { extra })).stdout).toContain('OK');
  });
});

describe('a copy without a hub', { timeout: LIMIT }, () => {
  it.each([
    ['an installed version', true, 'Run the installer again'],
    ['a checkout that was not built', false, 'pnpm build'],
  ])('is %s: start says so', async (_what, installed, message) => {
    const box = newBox();
    const root = path.join(box.home, 'copy');
    fs.cpSync(box.rootOf('one'), root, { recursive: true });
    fs.rmSync(path.join(root, 'apps', 'hub'), { recursive: true });
    if (installed) {
      const install = path.join(root, 'install.json');
      fs.writeFileSync(install, '{"version":"1.2.3-abc1234"}');
    }
    const mctl = path.join(root, 'apps/mctl/dist/index.js');
    const run = (command: string) =>
      runNode([mctl, 'hub', command], { cwd: box.work, env: box.env });
    const started = await run('start');
    expect(started.status).toBe(1);
    expect(started.stderr).toContain(message);
    // Nothing was made for a hub that does not exist.
    expect(fs.existsSync(path.join(box.home, '.m-control'))).toBe(false);
    expect(await run('status')).toMatchObject({ status: 1, stderr: '' });
    expect(await run('stop')).toMatchObject({ status: 0, stderr: '' });
  });
});

describe('the trial of the installer, --check', { timeout: LIMIT }, () => {
  // The real start file of the hub, not the one of the tests.
  const check = (box: Box, env: NodeJS.ProcessEnv) =>
    runNode(
      [path.join(box.rootOf('one'), 'apps/hub/src/index.js'), '--check'],
      {
        cwd: box.work,
        env,
      }
    );

  it('says its version, next to a hub that runs, and leaves no trace', async () => {
    const box = newBox();
    const { pid } = await box.started();
    // Whatever touches the machine ends it with another exit code.
    const trap = path.join(box.work, 'trap.js').replaceAll('\\', '/');
    fs.writeFileSync(
      trap,
      `const fs = require('fs'), net = require('net');
       const no = (what) => () => { fs.writeSync(2, what); process.exit(77); };
       net.Server.prototype.listen = no('listen');
       net.Socket.prototype.connect = no('connect');
       const open = fs.openSync;
       fs.openSync = (file, flags = 'r', ...rest) =>
         flags === 'r' || flags === 0 ? open(file, flags, ...rest) : no('openSync')();
       for (const it of ['open', 'writeFile', 'mkdir', 'rename', 'rm', 'stat', 'readdir'])
         fs.promises[it] = no(it);
       const sqlite = require('node:sqlite');
       sqlite.DatabaseSync = class extends sqlite.DatabaseSync {
         constructor(file) { super(file === ':memory:' ? file : no('a store')()); }
       };
       for (const name of ['writeFileSync', 'appendFileSync', 'mkdirSync', 'rmSync', 'open', 'writeFile', 'mkdir'])
         fs[name] = no(name);`
    );
    const before = filesBelow(box.home);
    for (const settings of [
      {},
      { M_CONTROL_STATE_DIR: path.join(box.work, 'not there') },
    ]) {
      const env = { ...box.env, M_CONTROL_HUB_PORT: 'nonsense', ...settings };
      expect(
        await check(box, { ...env, NODE_OPTIONS: `--require "${trap}"` })
      ).toMatchObject({ status: 0, stdout: 'hub 1.2.3-dev\n', stderr: '' });
    }
    expect(filesBelow(box.home)).toEqual(before);
    expect((await box.status())?.pid).toBe(pid);
  });

  it('fails when the hub loads, but its health does not work', async () => {
    const box = newBox();
    const file = path.join(box.rootOf('one'), 'apps/hub/src/app/health.js');
    const broken = path.join(box.work, 'broken.js').replaceAll('\\', '/');
    fs.writeFileSync(
      broken,
      `require(${JSON.stringify(file)}).health = () => ({ status: 'odd' });`
    );
    const NODE_OPTIONS = `--require "${broken}"`;
    const result = await check(box, { ...box.env, NODE_OPTIONS });
    expect(result).toMatchObject({ status: 1, stdout: '' });
    expect(result.stderr).toContain('status');
  });
});

describe('mctl hub stop', { timeout: LIMIT }, () => {
  it('returns when the process has ended, and leaves its log and its devices', async () => {
    const box = newBox();
    const { pid, port } = await box.started();
    const result = await box.mctl(['hub', 'stop']);
    expect(await isHubAlive(box.state, pid)).toBe(false);
    expect(result).toMatchObject({ status: 0, stderr: '' });
    expect(fs.readdirSync(box.state).sort()).toEqual([
      'devices.json',
      'hub-stop.txt',
      'hub.db',
      'logs',
    ]);
    expect(box.logLines().map((line) => line.event)).toEqual([
      'claude-folder',
      'started',
      'stopping',
      'stopped',
    ]);
    await expect(get(port, '/')).rejects.toThrow('ECONNREFUSED');
    const after = await box.mctl(['hub', 'status']);
    expect(after.status).toBe(1);
    expect(after.stdout).not.toContain('did not stop cleanly');
  });

  it('says that nothing runs, also when there never was a hub', async () => {
    const box = newBox();
    const result = await box.mctl(['hub', 'stop']);
    expect(result).toMatchObject({ status: 0, stderr: '' });
    expect(result.stdout).toContain('No hub runs');
    expect(fs.existsSync(box.state)).toBe(false);
  });

  it('lets a request end, and does not wait for an open connection', async () => {
    const box = newBox();
    const { port } = await box.started({ TRIAL_FAULT: 'patient' });
    // As a browser does: both stay open after their answer.
    const agents = [1, 2].map(() => new http.Agent({ keepAlive: true }));
    onTestFinished(() => agents.forEach((agent) => agent.destroy()));
    const [idle, busy] = agents;
    await get(port, '/idle', { agent: idle });
    const slow = get(port, '/api/test/slow', { agent: busy });
    await until('the request is on its way', () =>
      Object.values(busy.sockets).some((list) => list?.length)
    );
    await new Promise((resolve) => setTimeout(resolve, 200));

    const result = await box.mctl(['hub', 'stop']);
    expect(result).toMatchObject({ status: 0, stderr: '' });
    expect(await slow).toEqual({ status: 200, body: '{"done":true}' });
    expect(box.logLines().at(-1)).toMatchObject({ event: 'stopped' });
  });

  it('does not wait for a connection that is open and idle', async () => {
    const box = newBox();
    const { port } = await box.started({ TRIAL_FAULT: 'patient' });
    const agent = new http.Agent({ keepAlive: true });
    onTestFinished(() => agent.destroy());
    await get(port, '/idle', { agent });
    const silent = net.connect(port as number, '127.0.0.1');
    onTestFinished(() => void silent.destroy());
    silent.on('error', () => undefined);
    await until('it is connected', () => !silent.connecting);
    expect((await box.mctl(['hub', 'stop'])).status).toBe(0);
    expect(box.logLines().at(-1)).toMatchObject({ event: 'stopped' });
  });
});

describe('a stop that takes long', { timeout: LIMIT }, () => {
  /** A request that never gets an answer. */
  async function ask(box: Box, port: number | null, route: string) {
    const agent = new http.Agent();
    onTestFinished(() => agent.destroy());
    const failed = get(port, route, { agent, limitMs: 30_000 }).then(
      () => 'answered',
      (err: Error) => err.message
    );
    await until('the request is on its way', () =>
      Object.values(agent.sockets).some((list) => list?.length)
    );
    await new Promise((resolve) => setTimeout(resolve, 200));
    return { failed };
  }

  it('gives up on a request after 3 seconds, and is still clean', async () => {
    const box = newBox();
    const { pid, port } = await box.started();
    const { failed } = await ask(box, port, '/api/test/forever');
    // Two at once: both wait, and both are right.
    const stops = Promise.all([
      box.mctl(['hub', 'stop']),
      box.mctl(['hub', 'stop']),
    ]);
    // Three seconds in which it still answers, but gives nobody a way in.
    await until(
      'it stops',
      async () => (await box.status())?.phase === 'stopping'
    );
    for (const what of ['credential', 'code'] as const) {
      expect(await askHubForSecret(box.state, what)).toEqual({
        outcome: 'refused',
        reason: 'NOT_RUNNING',
      });
    }
    const results = await stops;
    for (const { status, stderr } of results)
      expect({ status, stderr }).toEqual({ status: 0, stderr: '' });
    expect(await isHubAlive(box.state, pid)).toBe(false);
    expect(await failed).toMatch(/hang up|ECONNRESET/);
    // And not 'stop-too-slow', as after 5 seconds.
    expect(box.logLines().at(-1)).toMatchObject({ event: 'stopped' });
    expect(fs.existsSync(hubRecordFile(box.state))).toBe(false);
  });

  it('ends after 5 seconds in any case, and says that in the log', async () => {
    const box = newBox();
    const { pid } = await box.started({ TRIAL_FAULT: 'stuck' });
    expect((await box.mctl(['hub', 'stop'])).status).toBe(0);
    expect(await isHubAlive(box.state, pid)).toBe(false);
    // The hub itself writes this. `mctl` ends one by force after 10 seconds, and then it is missing.
    expect(box.logLines().at(-1)).toMatchObject({ event: 'stop-too-slow' });
    const after = await box.mctl(['hub', 'status']);
    expect(after.stdout).toContain('did not stop cleanly');
    expect(after.stdout).toContain('It was told to stop');
  });
});

describe('mctl hub status', { timeout: LIMIT }, () => {
  it('shows what runs', async () => {
    const box = newBox();
    const { pid, port, since } = await box.started();
    const { status, stdout, stderr } = await box.mctl(['hub', 'status']);
    expect({ status, stderr }).toEqual({ status: 0, stderr: '' });
    for (const part of [
      `http://127.0.0.1:${port}`,
      '1.2.3-dev, checkout',
      box.rootOf('one'),
      since,
      String(pid),
      box.inState('logs', 'hub.log'),
    ]) {
      expect(stdout).toContain(part);
    }
    expect(stdout).not.toContain('not the hub of this mctl');
    expect(stdout).not.toContain('sign in');
  });

  it('says that the last one crashed, and the log says where', async () => {
    const box = newBox();
    await crash(box, await box.started());
    const result = await box.mctl(['hub', 'status']);
    expect(result.status).toBe(1);
    expect(result.stdout).toContain('did not stop cleanly');
    expect(result.stdout).toContain(box.inState('logs', 'hub.log'));
    expect(box.logLines().at(-1)).toMatchObject({
      level: 'error',
      event: 'crashed',
      error: 'Error',
      at: expect.arrayContaining([expect.stringContaining('trial-hub.js')]),
    });
    for (const file of fs.readdirSync(box.inState('logs'))) {
      const text = fs.readFileSync(box.inState('logs', file), 'utf-8');
      expect(text, file).not.toContain('MARKER');
    }
    // And the next one starts without anything to clean up.
    await box.started();
  });

  it('shows that the log cannot be written, and that the devices are lost', async () => {
    const box = newBox();
    fs.mkdirSync(box.inState('logs', 'hub.log'), { recursive: true });
    fs.writeFileSync(box.inState('devices.json'), '{ "formatVersion": 1, "hu');
    await box.started();
    const { status, stdout } = await box.mctl(['hub', 'status']);
    expect(status).toBe(0);
    expect(stdout).not.toContain('store');
    expect(stdout).toMatch(/cannot be written: E[A-Z]+/);
    expect(stdout).toContain('sign in again');
    expect(stdout).toContain(box.inState('devices.unreadable.json'));
  });

  it('says that the list of devices could not be opened, and what helps', async () => {
    const box = newBox();
    // A folder, which no system reads as a file.
    fs.mkdirSync(box.inState('devices.json'), { recursive: true });
    const start = await box.mctl(['hub', 'start']);
    expect(start.status, start.stderr).toBe(0);
    expect(start.stdout).toMatch(/http:[^]*could not be opened.*E[A-Z]+/);
    const { port } = (await box.status())!;
    const { status, stdout } = await box.mctl(['hub', 'status']);
    expect(status).toBe(0);
    expect(stdout).toMatch(/could not be opened.*E[A-Z]+/);
    expect(stdout).toContain(box.inState('devices.json'));
    expect(stdout).toContain('mctl hub start');
    expect(stdout).not.toContain('sign in again');
    // The board is there, and nobody gets a credential that would be lost.
    expect((await get(port, '/api/health')).status).toBe(200);
    await expect(signIn(box.state, port)).rejects.toThrow('500');
    expect(fs.readdirSync(box.state)).not.toContain('devices.unreadable.json');
    expect(box.logLines()).toContainEqual(
      expect.objectContaining({ event: 'devices-not-opened' })
    );
  });
});

describe('a hub with a config that it cannot use', { timeout: LIMIT }, () => {
  it('runs, and says so to whoever starts it, asks it or has its page', async () => {
    const box = newBox();
    const config = path.join(box.home, '.m-control', 'config.json');
    fs.mkdirSync(path.dirname(config), { recursive: true });
    // A token without quotes, in a file with a path and a label.
    fs.writeFileSync(
      config,
      '{"configVersion":1,"agents":{"claude":{"profiles":[{"label":"zebra","dir":"/zebra"}]}},"tools":{"x":{"token":zebra-98765}}}'
    );
    const start = await box.mctl(['hub', 'start']);
    expect(start.status, start.stderr).toBe(0);
    expect(start.stdout).toMatch(/http:[^]*config was not used[^]*mctl doctor/);
    const again = await box.mctl(['hub', 'start']);
    expect(again.stdout).toContain('config was not used');
    const status = await box.mctl(['hub', 'status']);
    expect(status.status).toBe(0);
    expect(status.stdout).toContain('config was not used');

    const hub = (await box.status())!;
    expect(hub.configNotUsed).toBe(true);
    const stream = openStream(hub.port);
    onTestFinished(() => stream.leave());
    await stream.hello(await signIn(box.state, hub.port));
    expect((await stream.until(1))[0]).toMatchObject({
      type: 'start',
      notices: [{ kind: 'config-not-used' }],
    });
    const lines = box.logLines();
    expect(lines).toContainEqual(
      expect.objectContaining({ event: 'config-not-used', because: 'file' })
    );
    expect(
      JSON.stringify([start, again, status, hub, stream.got, lines])
    ).not.toMatch(/zebra|98765/);

    // Mended, and started again.
    fs.writeFileSync(config, '{"configVersion":1}');
    await box.mctl(['hub', 'stop']);
    expect((await box.mctl(['hub', 'start'])).stdout).not.toContain('config');
  });
});

describe('mctl hub', { timeout: LIMIT }, () => {
  it.each([
    [[]],
    [['stat']],
    [['start', 'now']],
    [['constructor']],
    [['open', '--print']],
    [['stop', '--after-switch', 'x']],
    [['status', '--after-switch']],
    [['start', '--after-switch', 'x']],
  ])('with %j shows how to use it, and exits with 1', async (args) => {
    const box = newBox();
    const result = await box.mctl(['hub', ...args]);
    expect(result.status).toBe(1);
    expect(result.stdout).toBe('');
    for (const word of ['start', 'stop', 'status', 'open']) {
      expect(result.stderr).toContain(`mctl hub ${word}`);
    }
    expect(result.stderr).not.toContain('--after-switch');
    expect(fs.existsSync(box.state)).toBe(false);
  });

  it('is in the help', async () => {
    expect((await newBox().mctl([])).stdout).toContain('mctl hub start');
  });

  it('leaves the folder of an installed version alone', async () => {
    const box = newBox();
    await box.started();
    await box.mctl(['hub', 'stop']);
    expect(fs.readdirSync(path.join(box.home, '.m-control'))).toEqual([
      'state-dev',
    ]);
    expect(fs.existsSync(hubRecordFile(box.state))).toBe(false);
  });
});

// Windows has no signals: there Ctrl+C can only be tried by hand.
describe.skipIf(WINDOWS)('in the foreground', { timeout: LIMIT }, () => {
  it.each(['SIGINT', 'SIGTERM', 'SIGHUP'] as const)(
    '%s stops it cleanly',
    async (signal) => {
      const box = newBox();
      const bundle = path.join(
        box.rootOf('one'),
        'apps/hub/dist/bundle/index.js'
      );
      const child = spawn(process.execPath, [bundle], {
        env: box.env,
        stdio: 'ignore',
      });
      const ended = new Promise((resolve) => child.once('exit', resolve));
      onTestFinished(() => void child.kill('SIGKILL'));
      await until(
        'the hub runs',
        async () => (await box.status())?.phase === 'running'
      );
      child.kill(signal);
      expect(await ended).toBe(0);
      expect(box.logLines()).toContainEqual(
        expect.objectContaining({ event: 'stopping', reason: signal })
      );
    }
  );
});
