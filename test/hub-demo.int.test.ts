import { createHash } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import type { AgentSession, StreamMessage } from '@m-control/contracts';
import {
  type HubStatus,
  askHub,
  askHubForDevices,
  askHubForSecret,
  hubDemoMark,
  hubLogFile,
  showDemo,
} from '@m-control/core';
import { openStream } from '@m-control/test-support';
import { type TestContext, describe, expect, it, onTestFinished } from 'vitest';
import {
  type Box,
  end,
  get,
  hang,
  isHubAlive,
  newBox,
  newInstalledBox,
  runNode,
  signIn,
  until,
  useHubBuild,
} from './hub-sandbox';

/**
 * A demo hub next to a real one, as real processes. What must never happen comes first: a made-up
 * session in a real hub, or real state in a demo. What a demo shows, frame by frame:
 * apps/hub/test/demo.test.ts. That the page says so: scripts/smoke-page-demo.mjs.
 */

useHubBuild();

const LIMIT = 120_000;

const statusOf = async (stateDir: string): Promise<HubStatus | undefined> => {
  const answer = await askHub(stateDir, 'status');
  return answer.outcome === 'answered' ? answer.status : undefined;
};
async function startDemo(box: Box, ...more: string[]): Promise<HubStatus> {
  const { status, stdout, stderr } = await box.mctl([
    'hub',
    'start',
    ...(more.length > 0 ? more : ['--demo']),
  ]);
  expect(status, stderr).toBe(0);
  expect(stdout).toContain('made up');
  const hub = (await statusOf(box.demo)) as HubStatus;
  expect(hub).toMatchObject({ phase: 'running', demo: true });
  expect(stdout).toContain(`http://127.0.0.1:${hub.port}`);
  return hub;
}

/** Every file below a folder, with what is in it, but for what is in `demo`. */
const contentOf = (folder: string) =>
  Object.fromEntries(
    fs
      .readdirSync(folder, { recursive: true, encoding: 'utf-8' })
      .filter((name) => !/^demo[\\/]/.test(name))
      .map((name) => {
        const file = path.join(folder, name);
        const isFile = fs.lstatSync(file).isFile();
        const content = isFile ? fs.readFileSync(file) : 'no file';
        return [name, createHash('sha256').update(content).digest('hex')];
      })
  );

/** A browser that is signed in, and follows the stream from its beginning. */
async function follow(
  stateDir: string,
  port: number | null,
  whenDone: TestContext['onTestFinished'] = onTestFinished
) {
  const stream = openStream(port);
  whenDone(() => stream.leave());
  await stream.hello(await signIn(stateDir, port));
  const [start, snapshot] = await stream.until(2);
  return {
    stream,
    start: start as Extract<StreamMessage, { type: 'start' }>,
    sessions: (snapshot as Extract<StreamMessage, { type: 'snapshot' }>)
      .sessions,
  };
}
/** What stays the same from run to run: all but the times and the id of the hub. */
const fixed = (sessions: AgentSession[]) =>
  sessions.map((session) => ({
    ...session,
    hubId: '',
    readAt: '',
    statusSince: session.statusSince === null ? null : '',
  }));

describe('a demo next to a real hub', { timeout: LIMIT }, () => {
  it('runs at the same time, and each command means its own', async () => {
    const box = newBox();
    const real = await box.started();
    const demo = await startDemo(box);
    expect(demo.pid).not.toBe(real.pid);
    expect(demo.port).not.toBe(real.port);
    expect(real).not.toHaveProperty('demo');

    const both = await box.mctl(['hub', 'status']);
    expect(both.status).toBe(0);
    expect(both.stdout).toMatch(/^The hub runs\.\n/);
    expect(both.stdout).toContain(`Process:  ${real.pid}\n`);
    expect(both.stdout).toContain(
      `A demo hub runs too: http://127.0.0.1:${demo.port} (mctl hub stop --demo)\n`
    );
    const mine = await box.mctl(['hub', 'status', '--demo']);
    expect(mine.status).toBe(0);
    expect(mine.stdout).toMatch(
      /^The demo hub runs\. Its sessions are made up\.\n/
    );
    expect(mine.stdout).toContain(`Process:  ${demo.pid}\n`);

    // Nothing made up is in the real one, and it says of itself that it is no demo.
    const there = await follow(box.state, real.port);
    expect(there.start.demo).toBe(false);
    expect(there.sessions).toEqual([]);
    const here = await follow(box.demo, demo.port);
    expect(here.start.demo).toBe(true);
    expect(here.sessions.length).toBeGreaterThan(6);
    expect(here.start.hubId).not.toBe(there.start.hubId);
    // A browser of the one is a stranger to the other.
    const credential = await signIn(box.demo, demo.port);
    const asked = await get(real.port, '/api/none', { credential });
    expect(asked.status).toBe(401);

    const stopped = await box.mctl(['hub', 'stop', '--demo']);
    expect(stopped).toMatchObject({ status: 0, stderr: '' });
    expect(await isHubAlive(box.demo, demo.pid)).toBe(false);
    expect((await box.status())?.pid).toBe(real.pid);
    const alone = await box.mctl(['hub', 'status']);
    expect(alone.stdout).not.toContain('demo');
  });

  it('leaves nothing in the folder of the real hub but its own folder', async () => {
    const box = newBox();
    await box.started();
    await box.mctl(['hub', 'stop']);
    const before = contentOf(box.state);
    expect(Object.keys(before)).toContain('devices.json');

    const demo = await startDemo(box);
    await signIn(box.demo, demo.port);
    await box.mctl(['hub', 'open', '--no-browser', '--demo']);
    await box.mctl(['hub', 'stop', '--demo']);
    const { demo: folder, ...after } = contentOf(box.state);
    expect(after).toEqual(before);
    expect(folder).toBeDefined();
    expect(fs.existsSync(hubDemoMark(box.demo))).toBe(true);
    // The real hub starts as if there had never been a demo.
    const real = await box.started();
    expect(await box.mctl(['hub', 'status'])).toMatchObject({ status: 0 });
    expect((await follow(box.state, real.port)).sessions).toEqual([]);
  });

  it('is left alone by the commands of the real hub, also when no other runs', async () => {
    const box = newBox();
    const demo = await startDemo(box);
    const stopped = await box.mctl(['hub', 'stop']);
    expect(stopped).toMatchObject({ status: 0, stdout: 'No hub runs.\n' });
    const status = await box.mctl(['hub', 'status']);
    expect(status.status).toBe(1);
    expect(status.stdout).toBe(
      'No hub runs.\nStart it with: mctl hub start\n' +
        `A demo hub runs: http://127.0.0.1:${demo.port} (mctl hub stop --demo)\n`
    );
    const open = await box.mctl(['hub', 'open', '--no-browser']);
    expect(open.status).toBe(1);
    expect(open.stderr).toContain('No hub runs');
    expect((await statusOf(box.demo))?.pid).toBe(demo.pid);
  });

  it('starts and stops at the same moment as the real one', async () => {
    const box = newBox();
    for (let round = 0; round < 3; round++) {
      const started = await Promise.all([
        box.mctl(['hub', 'start']),
        box.mctl(['hub', 'start', '--demo']),
        box.mctl(['hub', 'start', '--demo']),
        box.mctl(['hub', 'start']),
      ]);
      for (const { status, stderr } of started) expect(status, stderr).toBe(0);
      const real = (await box.status()) as HubStatus;
      const demo = (await statusOf(box.demo)) as HubStatus;
      expect([real.demo, demo.demo]).toEqual([undefined, true]);
      expect((await follow(box.state, real.port)).sessions).toEqual([]);
      const stopped = await Promise.all([
        box.mctl(['hub', 'stop', '--demo']),
        box.mctl(['hub', 'stop']),
      ]);
      for (const { status, stderr } of stopped) expect(status, stderr).toBe(0);
      expect(await isHubAlive(box.state, real.pid)).toBe(false);
      expect(await isHubAlive(box.demo, demo.pid)).toBe(false);
    }
  });

  it('takes a port of its own, whatever the port of the real hub is', async () => {
    const box = newBox();
    const { port } = await box.started();
    await box.mctl(['hub', 'stop']);
    // Free by now, so whoever reads this variable gets it.
    const extra = { M_CONTROL_HUB_PORT: String(port) };
    await box.mctl(['hub', 'start', '--demo'], { extra });
    expect((await statusOf(box.demo))?.port).not.toBe(port);
  });

  it('is inside of the folder that M_CONTROL_STATE_DIR names', async () => {
    const box = newBox();
    const extra = { M_CONTROL_STATE_DIR: 'here' };
    const { status, stderr } = await box.mctl(['hub', 'start', '--demo'], {
      extra,
    });
    expect(status, stderr).toBe(0);
    const place = path.join(box.work, 'here', 'demo');
    expect(await statusOf(place)).toMatchObject({ demo: true });
    expect(fs.readdirSync(path.join(box.work, 'here'))).toEqual(['demo']);
    expect(fs.existsSync(path.join(place, 'demo'))).toBe(false);
  });

  it('does not start on the port of the real hub, and names its own variable', async () => {
    const box = newBox();
    const { pid, port } = await box.started();
    const { status, stderr } = await box.mctl(['hub', 'start', '--demo'], {
      extra: { M_CONTROL_DEMO_PORT: String(port) },
    });
    expect(status).toBe(1);
    expect(stderr).toMatch(/^The demo hub did not start/);
    expect(stderr).toContain(`Port ${port} is in use`);
    expect(stderr).toContain('M_CONTROL_DEMO_PORT');
    expect(stderr).not.toContain('M_CONTROL_HUB_PORT');
    expect((await box.status())?.pid).toBe(pid);
    // What it has left in its folder is no reason to refuse it the next time.
    await startDemo(box);
  });

  it('that has crashed is told with its own commands, and starts again', async () => {
    const box = newBox();
    const real = await box.started();
    const { pid } = await startDemo(box);
    await end(box.demo, pid);
    const { status, stdout } = await box.mctl(['hub', 'status', '--demo']);
    expect(status).toBe(1);
    expect(stdout).toMatch(/^No demo hub runs\.\n/);
    expect(stdout).toContain('did not stop cleanly');
    expect(stdout).toContain('Start it with: mctl hub start --demo\n');
    const about = await box.mctl(['hub', 'status']);
    expect(about.stdout).not.toMatch(/demo|did not stop/);
    await startDemo(box);
    expect((await box.status())?.pid).toBe(real.pid);
  });

  it('goes on when another version is installed', async () => {
    const box = newInstalledBox(onTestFinished, [
      '1.0.0-aaaaaaa',
      '1.1.0-bbbbbbb',
    ]);
    const demo = await startDemo(box);
    const none = await box.afterSwitch();
    expect(none).toMatchObject({ status: 0, stdout: '', stderr: '' });
    const old = await box.started();
    const { status, stderr } = await box.mctl(['rollback']);
    expect(status, stderr).toBe(0);
    const now = await box.status();
    expect(now?.version).toBe('1.1.0-bbbbbbb');
    expect(now?.pid).not.toBe(old.pid);
    expect(await statusOf(box.demo)).toMatchObject({
      pid: demo.pid,
      version: '1.0.0-aaaaaaa',
    });
    const again = await box.mctl(['hub', 'start', '--demo']);
    expect(again.status).toBe(1);
    expect(again.stderr).toContain("Run 'mctl hub stop --demo' first");
    // Also when the variable leads to the folder of the demo.
    const extra = { M_CONTROL_STATE_DIR: box.demo };
    expect(await box.afterSwitch(extra)).toMatchObject({ status: 0 });
    expect((await statusOf(box.demo))?.pid).toBe(demo.pid);
  });
});

/** Most of their time is limits and waiting, so they run next to each other. */
describe.concurrent('a demo', { timeout: LIMIT }, () => {
  it('that hangs costs `status` a moment, and says nothing', async ({
    onTestFinished,
  }) => {
    const box = newBox(onTestFinished);
    const { pid } = await box.started();
    await startDemo(box);
    const other = { state: box.demo, status: () => statusOf(box.demo) };
    await hang(other);
    // Whoever waits for a second or more waits for a minute in this `mctl`, and the test gives up on it before that.
    const patient = path.join(box.work, 'patient.js').replaceAll('\\', '/');
    fs.writeFileSync(
      patient,
      `const set = setTimeout;
       globalThis.setTimeout = (act, ms) => set(act, ms >= 1000 ? 60_000 : ms);`
    );
    const { status, stdout, stderr } = await box.mctl(['hub', 'status'], {
      extra: { NODE_OPTIONS: `--require "${patient}"` },
    });
    expect({ status, stderr }).toEqual({ status: 0, stderr: '' });
    expect(stdout).toContain(`Process:  ${pid}\n`);
    expect(stdout).not.toContain('demo');
    // It is told by its folder that it is a demo, so it can be ended.
    const stopped = await box.mctl(['hub', 'stop', '--demo']);
    expect(stopped.status, stopped.stderr).toBe(0);
    expect((await box.status())?.pid).toBe(pid);
  });

  // Windows deletes no folder that a process works in.
  it.skipIf(process.platform === 'win32')(
    'can lose its folder, and then it can still be ended and started',
    async ({ onTestFinished }) => {
      const box = newBox(onTestFinished);
      const real = await box.started();
      const { pid } = await startDemo(box);
      fs.rmSync(box.demo, { recursive: true });
      const status = await box.mctl(['hub', 'status']);
      expect(status.status, status.stderr).toBe(0);
      const stopped = await box.mctl(['hub', 'stop', '--demo']);
      expect(stopped.status, stopped.stderr).toBe(0);
      expect(await isHubAlive(box.demo, pid)).toBe(false);
      await startDemo(box);
      expect((await box.status())?.pid).toBe(real.pid);
    }
  );

  it('that nobody touches plays by itself', async ({ onTestFinished }) => {
    const box = newBox(onTestFinished);
    const { port } = await startDemo(box);
    const { stream, sessions } = await follow(box.demo, port, onTestFinished);
    const began = new Map(sessions.map(({ id, status }) => [id, status]));
    await until(
      'a session has another status',
      () =>
        stream.got.some(
          (message) =>
            message.type === 'changed' &&
            message.topic === 'sessions' &&
            began.get(message.entity.id) !== message.entity.status
        ),
      10_000
    );
  });

  it('shows one frame on command, without a pause, and stays so', async ({
    onTestFinished,
  }) => {
    const box = newBox(onTestFinished);
    const { port } = await startDemo(box, '--demo=empty');
    const { stream } = await follow(box.demo, port, onTestFinished);
    const at = '2027-01-01T12:00:00.000Z';
    const show = (frame: number) =>
      showDemo(box.demo, { scene: 'day', frame, at });
    expect(await show(0)).toEqual({ outcome: 'shown' });
    const isWaiting = (from: number) =>
      stream.got
        .slice(from)
        .flatMap((message) =>
          message.type === 'changed' && message.topic === 'sessions'
            ? [`${message.entity.title}: ${message.entity.status}`]
            : []
        );
    await stream.until(10);
    expect(isWaiting(2)).toContain('Offline queue for uploads: working');
    // Now this session waits.
    expect(await show(2)).toEqual({ outcome: 'shown' });
    await stream.until(18);
    expect(isWaiting(10)).toContain(
      'Offline queue for uploads: awaiting-input'
    );
    const times = stream.got
      .slice(10)
      .map(
        (message) =>
          'entity' in message &&
          'readAt' in message.entity &&
          message.entity.statusSince
      );
    expect(times).toContain(at);
    // Longer than from one frame that plays to the next.
    await new Promise((resolve) => setTimeout(resolve, 6000));
    expect(stream.got).toHaveLength(18);
  });
});

describe('the folder of the other', { timeout: LIMIT }, () => {
  /** Both ways to start a hub: by mctl, and the process alone, which has to refuse it by itself. */
  const byMctl = (box: Box, state: string, ...demo: string[]) =>
    box.mctl(['hub', 'start', ...demo], {
      extra: { M_CONTROL_STATE_DIR: state },
    });
  const byHand = async (box: Box, state: string, ...demo: string[]) =>
    runNode(
      [path.join(box.rootOf('one'), 'apps/hub/dist/bundle/index.js'), ...demo],
      { cwd: box.work, env: { ...box.env, M_CONTROL_STATE_DIR: state } }
    );
  const filesOf = (folder: string) => ({
    content: contentOf(folder),
    // Also what was written with the same content.
    times: fs
      .readdirSync(folder, { recursive: true, encoding: 'utf-8' })
      .map((name) => [name, fs.lstatSync(path.join(folder, name)).mtimeMs]),
  });

  it.each([
    ['mctl', byMctl],
    ['the hub itself', byHand],
  ])('of a demo is refused to a real hub by %s', async (_who, start) => {
    const box = newBox();
    await startDemo(box);
    await box.mctl(['hub', 'stop', '--demo']);
    const before = filesOf(box.demo);
    const { status, stderr } = await start(box, box.demo);
    expect(status).toBe(1);
    expect(stderr).toContain('belongs to a demo hub');
    expect(filesOf(box.demo)).toEqual(before);
    expect(await askHub(box.demo, 'status')).toEqual({ outcome: 'nobody' });
  });

  it.each([
    ['mctl', byMctl],
    ['the hub itself', byHand],
  ])('of a real hub is refused to a demo by %s', async (_who, start) => {
    const box = newBox();
    await box.started();
    await box.mctl(['hub', 'stop']);
    const other = path.join(box.work, 'other');
    fs.mkdirSync(other);
    fs.symlinkSync(box.state, path.join(other, 'demo'), 'junction');
    const before = filesOf(box.state);
    const { status, stderr } = await start(box, other, '--demo');
    expect(status).toBe(1);
    expect(stderr).toContain('no demo');
    expect(filesOf(box.state)).toEqual(before);
    expect(await box.status()).toBeUndefined();
  });

  it('is never used by both, when they start at once in a new one', async () => {
    const box = newBox();
    for (let round = 0; round < 4; round++) {
      const parent = path.join(box.work, `round-${round}`);
      const place = path.join(parent, 'demo');
      const at = { TRIAL_AT: String(Date.now() + 1500) };
      const results = await Promise.all([
        box.mctl(['hub', 'start'], {
          extra: { ...at, M_CONTROL_STATE_DIR: place },
        }),
        box.mctl(['hub', 'start', '--demo'], {
          extra: { ...at, M_CONTROL_STATE_DIR: parent },
        }),
      ]);
      const codes = results.map(({ status }) => status);
      const said = results.map(({ stderr }) => stderr).join('\n');
      expect(codes.sort(), said).toEqual([0, 1]);
      const hub = await statusOf(place);
      // The mark says who the folder belongs to, and that is who runs there.
      expect(hub?.phase).toBe('running');
      expect(fs.existsSync(hubDemoMark(place))).toBe(hub?.demo === true);
    }
  });

  it('is refused also when the other came and went in the middle of a start', async () => {
    const box = newBox();
    const place = path.join(box.work, 'demo');
    // It has found an empty folder, and does not have the lock yet.
    const late = byHand(
      { ...box, env: { ...box.env, TRIAL_FAULT: 'late' } },
      place
    );
    const reached = path.join(box.work, 'late');
    await until('the real hub has looked', () => fs.existsSync(reached));
    const extra = { M_CONTROL_STATE_DIR: box.work };
    await box.mctl(['hub', 'start', '--demo'], { extra });
    await box.mctl(['hub', 'stop', '--demo'], { extra });
    const state = () =>
      ['devices.json', 'hub.db', 'demo.txt'].map((name) =>
        fs.readFileSync(path.join(place, name)).toString('hex')
      );
    const before = state();
    fs.rmSync(reached);
    const { status, stderr } = await late;
    expect(status).toBe(1);
    expect(stderr).toContain('belongs to a demo hub');
    expect(state()).toEqual(before);
    expect(await askHub(place, 'status')).toEqual({ outcome: 'nobody' });
  });

  it('is told while a real hub runs in it, and that one is never ended or opened', async () => {
    const box = newBox();
    const { pid } = await box.started();
    const parent = path.join(box.work, 'other');
    fs.mkdirSync(parent);
    fs.symlinkSync(box.state, path.join(parent, 'demo'), 'junction');
    const extra = { M_CONTROL_STATE_DIR: parent };
    // The one that `open` wrote for the real hub.
    const file = box.inState('open.html');
    fs.writeFileSync(file, 'of the real hub');
    for (const command of ['start', 'stop', 'open', 'devices']) {
      const args = ['hub', command, '--demo'];
      const { status, stderr } = await box.mctl(args, { extra });
      expect(status, command).toBe(1);
      expect(stderr, command).toContain('no demo');
      expect(fs.readFileSync(file, 'utf-8'), command).toBe('of the real hub');
    }
    const status = await box.mctl(['hub', 'status', '--demo'], { extra });
    expect(status.stdout).toMatch(/^The hub runs\. It is no demo\.\n/);
    expect((await box.status())?.pid).toBe(pid);
  });

  it('of a demo that has lost its mark is left as it is, and is reached as the message says', async () => {
    const box = newBox();
    const { pid } = await startDemo(box);
    fs.rmSync(hubDemoMark(box.demo));
    const file = path.join(box.demo, 'open.html');
    fs.writeFileSync(file, 'of the demo');
    // A link, so that the folder above is not the one of the demo.
    const link = path.join(box.work, 'link');
    fs.symlinkSync(box.demo, link, 'junction');
    for (const command of ['start', 'stop']) {
      const { status, stderr } = await box.mctl(['hub', command], {
        extra: { M_CONTROL_STATE_DIR: link },
      });
      expect(status, command).toBe(1);
      expect(stderr, command).toContain('belongs to a demo hub');
      expect(stderr, command).toContain('as it was when that demo was started');
      expect(stderr, command).toContain('use --demo');
      expect(fs.readFileSync(file, 'utf-8'), command).toBe('of the demo');
    }
    expect((await statusOf(box.demo))?.pid).toBe(pid);
    // As it was then: not the folder above the link.
    const stopped = await box.mctl(['hub', 'stop', '--demo']);
    expect(stopped.status, stopped.stderr).toBe(0);
    expect(await statusOf(box.demo)).toBeUndefined();
  });

  it('is refused by every command of the real hub, while a demo runs in it and when it hangs', async () => {
    const box = newBox();
    const { pid, port } = await startDemo(box);
    const credential = await signIn(box.demo, port);
    const listed = await askHubForDevices(box.demo);
    const [, browser] = 'devices' in listed ? listed.devices : [];
    const extra = { M_CONTROL_STATE_DIR: box.demo };
    const refuses = async (...args: string[]) => {
      const { status, stdout, stderr } = await box.mctl(['hub', ...args], {
        extra,
      });
      const what = args.join(' ');
      expect({ status, stdout }, what).toEqual({ status: 1, stdout: '' });
      expect(stderr, what).toContain(`${box.demo} belongs to a demo hub`);
      expect(stderr, what).toContain('as it was when that demo was started');
      expect(stderr, what).toContain('use --demo');
    };
    for (const command of ['start', 'stop', 'status', 'open', 'devices'])
      await refuses(command);
    await refuses('open', '--no-browser');
    await refuses('devices', 'remove', browser.id);
    expect((await statusOf(box.demo))?.pid).toBe(pid);
    expect((await get(port, '/api/none', { credential })).status).toBe(404);
    expect(fs.existsSync(path.join(box.demo, 'open.html'))).toBe(false);

    await hang({ state: box.demo, status: () => statusOf(box.demo) });
    await refuses('stop');
    await refuses('status');
    for (const command of ['start', 'stop'])
      expect(
        await box.mctl(['hub', command, '--after-switch'], { extra })
      ).toMatchObject({ status: 0, stdout: '', stderr: '' });
    expect(await isHubAlive(box.demo, pid)).toBe(true);
  });

  it('is told of a real hub that hangs in it, without a command that leaves it alone', async () => {
    const box = newBox();
    const { pid } = await box.started();
    const parent = path.join(box.work, 'other');
    fs.mkdirSync(parent);
    fs.symlinkSync(box.state, path.join(parent, 'demo'), 'junction');
    const extra = { M_CONTROL_STATE_DIR: parent };
    await hang(box);
    const { status, stdout, stderr } = await box.mctl(
      ['hub', 'status', '--demo'],
      { extra }
    );
    expect({ status, stdout }).toEqual({ status: 1, stdout: '' });
    expect(stderr).toContain('has the state of a hub that is no demo');
    expect(stderr).toContain('does not answer');
    expect(stderr).not.toContain('mctl hub');
    const stop = await box.mctl(['hub', 'stop', '--demo'], { extra });
    expect(stop.status).toBe(1);
    expect(stop.stderr).toContain('no demo');
    expect(await isHubAlive(box.state, pid)).toBe(true);
  });
});

describe('what a demo shows', { timeout: LIMIT }, () => {
  it('is the same in every run', async () => {
    const box = newBox();
    const runs = [];
    for (let run = 0; run < 2; run++) {
      const { port } = await startDemo(box, '--demo=twenty');
      runs.push((await follow(box.demo, port)).sessions);
      await box.mctl(['hub', 'stop', '--demo']);
    }
    expect(runs[0]).toHaveLength(20);
    expect(fixed(runs[1])).toEqual(fixed(runs[0]));
  });

  it('changes with another scene, and the same hub goes on', async () => {
    const box = newBox();
    const { pid, port } = await startDemo(box);
    expect((await startDemo(box, '--demo=twenty')).pid).toBe(pid);
    expect((await follow(box.demo, port)).sessions).toHaveLength(20);
    // Without a scene it stays as it is.
    expect((await startDemo(box)).pid).toBe(pid);
    expect((await follow(box.demo, port)).sessions).toHaveLength(20);
    const odd = await box.mctl(['hub', 'start', '--demo=nope']);
    expect(odd.status).toBe(1);
    expect(odd.stderr).toContain('every-status');
    expect((await statusOf(box.demo))?.pid).toBe(pid);
  });

  it('is nothing for a scene that does not exist: no hub starts', async () => {
    const box = newBox();
    const { status, stderr } = await box.mctl(['hub', 'start', '--demo=nope']);
    expect(status).toBe(1);
    expect(stderr).toContain(
      'day, one, twenty, empty, every-status, long-names'
    );
    expect(await askHub(box.demo, 'status')).toEqual({ outcome: 'nobody' });
  });

  it('cannot be asked of a real hub', async () => {
    const box = newBox();
    const { port } = await box.started();
    expect(await showDemo(box.state, { scene: 'day' })).toEqual({
      outcome: 'refused',
      reason: 'NO_DEMO',
    });
    // The bare command too, which `showDemo` never sends to it.
    expect(await askHubForSecret(box.state, 'demo' as 'code')).toEqual({
      outcome: 'refused',
      reason: 'UNKNOWN_COMMAND',
    });
    expect((await follow(box.state, port)).sessions).toEqual([]);
  });

  it('is told in the page, in the log, and in the file that opens it', async () => {
    const box = newBox();
    const real = await box.started();
    const demo = await startDemo(box);
    const wordOf = async (port: number | null) =>
      /name="m-control-demo" content="(\w+)"/.exec(
        (await get(port, '/')).body
      )?.[1];
    expect(await wordOf(demo.port)).toBe('yes');
    expect(await wordOf(real.port)).toBe('no');
    expect(fs.readFileSync(hubLogFile(box.demo), 'utf-8')).toMatch(
      /"event":"started".*"demo":true/
    );
    expect(fs.readFileSync(hubLogFile(box.state), 'utf-8')).not.toContain(
      '"demo"'
    );
    const open = await box.mctl(['hub', 'open', '--demo', '--no-browser']);
    expect(open.status, open.stderr).toBe(0);
    const file = fs.readFileSync(open.stdout.trim(), 'utf-8');
    expect(file).toContain(`http://127.0.0.1:${demo.port}/`);
    expect(path.dirname(open.stdout.trim())).toBe(box.demo);
  });

  it.each([
    ['stop', '--demo=day'],
    ['status', '--demo=day'],
    ['open', '--demo=day'],
    ['start', '--demo', '--demo'],
    ['start', '--after-switch', '--demo'],
    ['stop', '--after-switch', '--demo'],
    ['--demo'],
  ])('is no option of: hub %s %s %s', async (...args) => {
    const box = newBox();
    const { status, stderr } = await box.mctl(['hub', ...args]);
    expect(status).toBe(1);
    expect(stderr).toMatch(/^Usage:/);
    expect(stderr).toContain('mctl hub start --demo');
    expect(fs.existsSync(box.state)).toBe(false);
  });
});
