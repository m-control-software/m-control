import { spawn } from 'child_process';
import * as fs from 'fs';
import * as net from 'net';
import * as path from 'path';
import { describe, expect, it, onTestFinished, type TestContext } from 'vitest';
import {
  type HubStatus,
  askHub,
  askHubForSecret,
  hubLockName,
  hubRecordFile,
  isHubLockHeld,
  openHubChannel,
} from '@m-control/core';
import {
  approve,
  bystander,
  get,
  hang,
  isAlive,
  isHubAlive,
  newInstalledBox,
  secretOf,
  signIn,
  stranger,
  until,
  useHubBuild,
  writeRecord,
} from './hub-sandbox';

/**
 * What happens to the hub when another version becomes the current one (ADR-0016). Every
 * switch here is a real `mctl rollback`; an install does the same with the hub at its end, by
 * the same script. scripts/smoke-install.mjs shows it with real installs.
 *
 * Most of the time goes into the limits of `mctl` itself, so the tests run next to each other.
 */

useHubBuild();

const LIMIT = 120_000;
const A = '1.0.0-aaaaaaa';
const B = '1.1.0-bbbbbbb';
/** From before there was a hub. */
const OLD = '0.4.0-0000000';

type Done = TestContext['onTestFinished'];
type Box = ReturnType<typeof newInstalledBox>;

const rootOf = (box: Box, version: string) => box.inHome('app', version);

/** `mctl rollback`, which has to work whatever it finds. */
async function rollback(box: Box, extra: NodeJS.ProcessEnv = {}) {
  const result = await box.mctl(['rollback'], { extra });
  expect(result.status, result.stderr).toBe(0);
  return result;
}

/** The hub of `version` runs, and it is the only one of this home. */
async function expectHubOf(box: Box, version: string): Promise<HubStatus> {
  const hub = await box.status();
  expect(hub).toMatchObject({
    phase: 'running',
    version,
    kind: 'installed',
    root: rootOf(box, version),
  });
  return hub as HubStatus;
}

async function expectNoHub(box: Box): Promise<void> {
  expect(await askHub(box.state, 'status')).toEqual({ outcome: 'nobody' });
}

/** A process that wants to become the hub of a version, and does not get far. */
async function faulty(
  box: Box,
  version: string,
  fault: string,
  whenDone: Done
): Promise<number> {
  fs.mkdirSync(box.state, { recursive: true });
  const file = path.join(rootOf(box, version), 'apps/hub/dist/bundle/index.js');
  const child = spawn(process.execPath, [file], {
    env: { ...box.env, TRIAL_FAULT: fault },
    stdio: 'ignore',
  });
  whenDone(() => void child.kill('SIGKILL'));
  await until('it has the lock', () => isHubLockHeld(box.state));
  return child.pid as number;
}

/**
 * This test plays a hub of version A that has the lock and never answers. When it is sent
 * `command`, it is gone at once, as a process that ends: `leave` is what it does before that.
 */
async function hubThatEndsAt(
  box: Box,
  command: string,
  whenDone: Done,
  leave: () => void = () => undefined
): Promise<void> {
  // The process of the record has to exist: on Windows nothing else tells it from a stranger.
  writeRecord(box, { pid: process.pid });
  const channel = openHubChannel(box.state);
  const sockets = new Set<net.Socket>();
  const servers: net.Server[] = [];
  let isGone = false;
  const go = () => {
    if (isGone) return;
    isGone = true;
    leave();
    for (const server of servers) server.close();
    for (const socket of sockets) socket.destroy();
    channel.close();
  };
  whenDone(go);
  for (const name of [hubLockName(box.state) as string, channel.address]) {
    const server = net.createServer((socket) => {
      sockets.add(socket);
      socket.on('error', () => undefined);
      socket.on('data', (data) => {
        if (String(data).includes(`"${command}"`)) go();
      });
    });
    servers.push(server);
    await new Promise<void>((resolve, reject) =>
      server.once('error', reject).listen(name, resolve)
    );
  }
}

describe.concurrent('a switch of the version', { timeout: LIMIT }, () => {
  it('replaces the hub that runs, back and forth, and never the one of a checkout', async ({
    onTestFinished,
  }) => {
    const box = newInstalledBox(onTestFinished, [A, B]);
    const first = await box.started();
    // Its state folder is another one, and it is up all the time.
    const checkout = { copy: 'one' };
    expect((await box.mctl(['hub', 'start'], checkout)).status).toBe(0);
    const devState = box.inHome('state-dev');
    const dev = await askHub(devState, 'status');
    // A browser keeps what it gets now. What mctl gets ends with the hub.
    const browser = await signIn(box.state, first.port);
    const mctl = await secretOf(box.state, 'credential');
    expect(await approve(first.port, mctl)).toBe(403);

    // Its output is read here until nobody holds it any more.
    const forth = await rollback(box);
    const second = await expectHubOf(box, B);
    expect(await isHubAlive(box.state, first.pid)).toBe(false);
    expect(forth.stderr).toBe('');
    expect(forth.stdout).toContain(A);
    expect(forth.stdout).toContain(`http://127.0.0.1:${second.port}`);
    expect(await approve(second.port, browser)).toBe(200);
    expect(await approve(second.port, mctl)).toBe(401);

    await rollback(box);
    const third = await expectHubOf(box, A);
    expect(await approve(third.port, browser)).toBe(200);
    // The other hub does not know either of them.
    const { port } = (dev as { status: HubStatus }).status;
    for (const text of [browser, await secretOf(box.state, 'credential')])
      expect(await approve(port, text)).toBe(401);
    expect(await isHubAlive(box.state, second.pid)).toBe(false);
    expect(await askHub(devState, 'status')).toEqual(dev);
    expect((await box.mctl(['hub', 'stop'], checkout)).status).toBe(0);
    await expectHubOf(box, A);
  });

  it('starts none when the user has stopped it, and does not mention it', async ({
    onTestFinished,
  }) => {
    const box = newInstalledBox(onTestFinished, [A, B]);
    await box.started();
    expect((await box.mctl(['hub', 'stop'])).status).toBe(0);
    for (const version of [B, A]) {
      const { stdout, stderr } = await rollback(box);
      expect(box.current()).toBe(version);
      expect(stdout + stderr).not.toMatch(/hub/i);
      await expectNoHub(box);
    }
  });

  it('makes nothing for a hub that was never used', async ({
    onTestFinished,
  }) => {
    const box = newInstalledBox(onTestFinished, [A, B]);
    const { stdout, stderr } = await rollback(box);
    expect(stdout + stderr).not.toMatch(/hub/i);
    expect(fs.readdirSync(box.inHome()).sort()).toEqual(['app', 'mctl.js']);
  });

  it('starts none when the last one crashed', async ({ onTestFinished }) => {
    const box = newInstalledBox(onTestFinished, [A, B]);
    const { port, pid } = await box.started();
    await get(port, '/api/test/crash');
    await until(
      'it has crashed',
      async () => !(await isHubAlive(box.state, pid))
    );
    await rollback(box);
    await expectNoHub(box);
  });

  it('leaves the hub alone when its version stays, as after an install of the same commit', async ({
    onTestFinished,
  }) => {
    const box = newInstalledBox(onTestFinished, [A, B]);
    const { pid } = await box.started();
    expect(await box.afterSwitch()).toMatchObject({
      status: 0,
      stdout: '',
      stderr: '',
    });
    expect((await expectHubOf(box, A)).pid).toBe(pid);
  });

  it('that was killed before it came to the hub is finished by the next install', async ({
    onTestFinished,
  }) => {
    const box = newInstalledBox(onTestFinished, [A, B]);
    await box.started();
    fs.writeFileSync(
      box.inHome('app', 'current.json'),
      JSON.stringify({ current: B, previous: A })
    );
    const seen = await box.mctl(['hub', 'status']);
    expect(seen.stdout).toContain('not the hub of this mctl');
    expect((await box.afterSwitch()).status).toBe(0);
    await expectHubOf(box, B);
  });

  it('replaces a hub that hangs, and says what it waits for', async ({
    onTestFinished,
  }) => {
    const box = newInstalledBox(onTestFinished, [A, B]);
    const { pid } = await box.started();
    await hang(box);
    const { stdout, stderr } = await rollback(box);
    expect(await isHubAlive(box.state, pid)).toBe(false);
    await expectHubOf(box, B);
    expect(stdout).toContain('10 seconds');
    expect(stderr).toContain(`process ${pid} was ended by force`);
  });

  it.for([['status'], ['stop']])(
    'replaces one that hangs and ends by itself when it is sent `%s`',
    async ([command], { onTestFinished }) => {
      const box = newInstalledBox(onTestFinished, [A, B]);
      await hubThatEndsAt(box, command, onTestFinished);
      const { stdout } = await rollback(box);
      expect(stdout).toContain('has ended by itself');
      await expectHubOf(box, B);
    }
  );

  it('starts none when the hub stops cleanly at the moment it is asked', async ({
    onTestFinished,
  }) => {
    const box = newInstalledBox(onTestFinished, [A, B]);
    await hubThatEndsAt(box, 'status', onTestFinished, () =>
      fs.rmSync(hubRecordFile(box.state))
    );
    const { stdout, stderr } = await rollback(box);
    expect(stdout + stderr).not.toMatch(/hub/i);
    await expectNoHub(box);
  });

  it('starts none when a clean stop has taken the record away already', async ({
    onTestFinished,
  }) => {
    const box = newInstalledBox(onTestFinished, [A, B]);
    await hubThatEndsAt(box, 'status', onTestFinished);
    // Its process still has the lock, for the last moment.
    fs.rmSync(hubRecordFile(box.state));
    const { stdout, stderr } = await rollback(box);
    expect(stdout + stderr).not.toMatch(/hub/i);
    await expectNoHub(box);
  });

  it('replaces one that hangs and has the same version', async ({
    onTestFinished,
  }) => {
    const box = newInstalledBox(onTestFinished, [A, B]);
    const { pid } = await box.started();
    await hang(box);
    expect((await box.afterSwitch()).status).toBe(0);
    expect(await isHubAlive(box.state, pid)).toBe(false);
    expect((await expectHubOf(box, A)).pid).not.toBe(pid);
  });

  it('replaces one that cannot be reached', async ({ onTestFinished }) => {
    const box = newInstalledBox(onTestFinished, [A, B]);
    const pid = await faulty(box, A, 'frozen', onTestFinished);
    await until('it is known', () => fs.existsSync(hubRecordFile(box.state)));
    await rollback(box);
    expect(isAlive(pid)).toBe(false);
    await expectHubOf(box, B);
  });

  /** What a program says that plays the hub of version A. */
  const asTheHubOf = (box: Box, pid: number) => ({
    phase: 'running',
    version: A,
    kind: 'installed',
    root: rootOf(box, A),
    pid,
    port: 6666,
    since: 'x',
  });

  it.for([
    ['between two versions with a hub', B],
    ['to a version from before the hub', OLD],
  ])(
    'ends nothing and starts nothing when another program has the place of the hub, %s',
    async ([, previous], { onTestFinished }) => {
      const box = newInstalledBox(onTestFinished, [A, previous], {
        withoutHub: [OLD],
      });
      const { pid, lives } = bystander(onTestFinished);
      // A hub was killed here, and its process id was given out again.
      writeRecord(box, { pid, proof: 'P' });
      const other = await stranger(box, onTestFinished, {
        answer: { ...asTheHubOf(box, pid), proof: 'made up' },
        has: ['channel', 'lock', `process-${pid}`],
      });
      const { stderr } = await rollback(box, other.foreign);
      // Only Linux shows that it is no hub of the user.
      expect(stderr).toContain(
        process.platform === 'win32'
          ? 'No hub was replaced. The switch is done.'
          : 'So there was no hub to replace. The switch is done.'
      );
      expect(stderr).toContain('another user of this computer');
      expect(stderr).not.toMatch(/WARN|could not be stopped/);
      expect(box.current()).toBe(previous);
      expect(lives()).toBe(true);
      expect(new Set(other.asked())).toEqual(new Set(['status']));
      expect(box.logLines()).toEqual([]);
    }
  );

  it('leaves a hub from before the proof alone, and says how to end it', async ({
    onTestFinished,
  }) => {
    const box = newInstalledBox(onTestFinished, [B, A]);
    const old = await stranger(box, onTestFinished, {
      answer: asTheHubOf(box, 1),
    });
    writeRecord(box, { pid: old.pid });
    const { status, stderr } = await box.afterSwitch();
    expect(status).toBe(0);
    expect(stderr).toContain('from before this version');
    expect(stderr).toContain(`process ${old.pid}`);
    expect(stderr).toContain('No hub was replaced. The switch is done.');
    expect(old.lives()).toBe(true);
    // What the message says works.
    await old.leave();
    await box.started();
    await expectHubOf(box, B);
  });

  it('replaces one that is just starting', async ({ onTestFinished }) => {
    const box = newInstalledBox(onTestFinished, [A, B]);
    const start = box.mctl(['hub', 'start'], {
      extra: { TRIAL_FAULT: 'starting' },
    });
    const { pid } = await until('it starts', async () => {
      const hub = await box.status();
      return hub?.phase === 'starting' ? hub : undefined;
    });
    // Nobody could use one yet.
    expect(await askHubForSecret(box.state, 'credential')).toEqual({
      outcome: 'refused',
      reason: 'NOT_RUNNING',
    });
    await rollback(box);
    expect(await isHubAlive(box.state, pid)).toBe(false);
    const hub = await expectHubOf(box, B);
    // The command that started it does not bring another one up.
    expect((await start).status).toBe(1);
    expect((await expectHubOf(box, B)).pid).toBe(hub.pid);
  });

  it('starts none when the user is just stopping it', async ({
    onTestFinished,
  }) => {
    const box = newInstalledBox(onTestFinished, [A, B]);
    // A part of it never closes, so its stop takes all of the 5 seconds that it may.
    await box.started({ TRIAL_FAULT: 'stuck' });
    const stop = box.mctl(['hub', 'stop']);
    await until(
      'it stops',
      async () => (await box.status())?.phase === 'stopping'
    );
    await rollback(box);
    await expectNoHub(box);
    expect((await stop).status).toBe(0);
  });

  it('says why the new hub does not start, how to try again and how to go back', async ({
    onTestFinished,
  }) => {
    const box = newInstalledBox(onTestFinished, [A, B]);
    const { pid } = await box.started();
    const { stderr } = await rollback(box, { TRIAL_FAULT: 'loading' });
    expect(stderr).toContain('it cannot be loaded');
    expect(stderr).toContain('mctl hub start');
    expect(stderr).toContain('mctl rollback');
    expect(await isHubAlive(box.state, pid)).toBe(false);
    await expectNoHub(box);
    // What the message says works.
    await rollback(box);
    await expectNoHub(box);
    await box.started();
    await expectHubOf(box, A);
  });

  it.for([
    ['between two versions with a hub', B],
    ['to a version from before the hub', OLD],
  ])(
    'leaves the hub of a checkout alone that has this state folder, %s',
    async ([, previous], { onTestFinished }) => {
      const box = newInstalledBox(onTestFinished, [A, previous], {
        withoutHub: [OLD],
      });
      const extra = { M_CONTROL_STATE_DIR: box.state };
      const start = await box.mctl(['hub', 'start'], { copy: 'one', extra });
      expect(start.status, start.stderr).toBe(0);
      const before = await box.status();
      expect(before?.kind).toBe('checkout');
      const { stdout } = await rollback(box);
      expect(box.current()).toBe(previous);
      expect(await box.status()).toEqual(before);
      expect(stdout).toContain(box.rootOf('one'));
    }
  );

  describe('to a version from before the hub', { timeout: LIMIT }, () => {
    const newOldBox = (whenDone: Done) =>
      newInstalledBox(whenDone, [B, OLD], { withoutHub: [OLD] });

    it('stops the hub that runs, and the way forward starts none', async ({
      onTestFinished,
    }) => {
      const box = newOldBox(onTestFinished);
      const { pid } = await box.started();
      const back = await rollback(box);
      expect(back.stderr).toBe('');
      expect(back.stdout).toContain('OK The hub has stopped');
      expect(box.current()).toBe(OLD);
      expect(await isHubAlive(box.state, pid)).toBe(false);
      await expectNoHub(box);

      await rollback(box);
      expect(box.current()).toBe(B);
      await expectNoHub(box);
      await box.started();
      await expectHubOf(box, B);
    });

    it('is done in one line when the mctl it leaves is missing', async ({
      onTestFinished,
    }) => {
      const box = newOldBox(onTestFinished);
      fs.rmSync(path.join(rootOf(box, B), 'apps/mctl/dist/bundle/index.js'));
      const { stderr } = await rollback(box);
      expect(box.current()).toBe(OLD);
      expect(stderr.trim().split('\n')).toEqual([
        expect.stringMatching(/hub of .* could not be stopped.*next update/),
      ]);
    });

    it('says nothing when no hub runs', async ({ onTestFinished }) => {
      const box = newOldBox(onTestFinished);
      const { stdout, stderr } = await rollback(box);
      expect(stdout + stderr).not.toMatch(/hub/i);
      expect(fs.existsSync(box.state)).toBe(false);
    });

    it('from another one like it does not ask for a hub', async ({
      onTestFinished,
    }) => {
      const older = '0.3.0-0000000';
      const box = newInstalledBox(onTestFinished, [OLD, older], {
        withoutHub: [OLD, older],
      });
      expect((await rollback(box)).stderr).toBe('');
      expect(box.current()).toBe(older);
    });

    it('ends one that hangs by force', async ({ onTestFinished }) => {
      const box = newOldBox(onTestFinished);
      const { pid } = await box.started();
      await hang(box);
      const { stderr } = await rollback(box);
      expect(stderr).toContain(`process ${pid} was ended by force`);
      expect(await isHubAlive(box.state, pid)).toBe(false);
      await expectNoHub(box);
      expect(box.current()).toBe(OLD);
    });

    it('starts none when one that hangs ends by itself', async ({
      onTestFinished,
    }) => {
      const box = newOldBox(onTestFinished);
      await hubThatEndsAt(box, 'stop', onTestFinished);
      const { stdout } = await rollback(box);
      expect(stdout).toContain('has ended by itself');
      await expectNoHub(box);
    });
  });
});

describe(
  'the way back from a hub that does not start',
  { timeout: LIMIT },
  () => {
    const THEN_START = 'mctl rollback, then mctl hub start';
    type IsRight = (text: string) => boolean;

    it.each<[string, string | undefined, IsRight]>([
      ['has a hub', A, (text) => text.includes(THEN_START)],
      [
        'has none',
        OLD,
        (text) =>
          !text.includes(THEN_START) && /mctl rollback.*has no hub/.test(text),
      ],
      ['is not there', undefined, (text) => !/rollback/.test(text)],
    ])(
      'is only named when it works: the version before %s',
      async (_what, previous, isRight) => {
        const box = newInstalledBox(onTestFinished, [B, previous ?? A], {
          withoutHub: [OLD],
        });
        fs.writeFileSync(
          box.inHome('app', 'current.json'),
          JSON.stringify({ current: B, previous })
        );
        await hubThatEndsAt(box, 'status', onTestFinished);
        const { status, stderr } = await box.afterSwitch({
          TRIAL_FAULT: 'loading',
        });
        expect(status).toBe(1);
        expect(stderr).toContain('it cannot be loaded');
        expect(stderr).toContain('mctl hub start');
        expect(isRight(stderr), stderr).toBe(true);
      }
    );
  }
);

describe('after-switch.js', { timeout: LIMIT }, () => {
  /** A stand-in for mctl that writes down its calls, and fails at one of them. */
  async function run(box: Box, failsAt: string) {
    fs.mkdirSync(box.inHome('chrome-bridge', 'extension'), { recursive: true });
    const calls = path.join(box.work, 'calls');
    fs.writeFileSync(
      path.join(rootOf(box, A), 'apps/mctl/dist/bundle/index.js'),
      `const [command] = process.argv.slice(2);
       require('fs').appendFileSync(${JSON.stringify(calls)}, command + ' ');
       if (command === '${failsAt}') { console.log('{ no JSON'); process.exit(1); }
       if (command === 'run') console.log('{"type":"result","payload":{"extensionChanged":true}}');`
    );
    const result = await box.afterSwitch();
    return { ...result, calls: fs.readFileSync(calls, 'utf-8') };
  }

  it.each([
    ['run', 'WARN chrome-bridge was not refreshed'],
    ['hub', 'WARN The hub'],
  ])(
    'does both of its jobs, also when `mctl %s` fails',
    async (failsAt, warning) => {
      const box = newInstalledBox(onTestFinished, [A, B]);
      const { status, stdout, stderr, calls } = await run(box, failsAt);
      expect(calls).toBe('run hub ');
      expect(status).toBe(1);
      expect(stderr.match(/^WARN .*/gm)).toEqual([
        expect.stringContaining(warning),
      ]);
      expect(stdout.includes('Reload button')).toBe(failsAt === 'hub');
    }
  );
});
