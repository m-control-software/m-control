import { type ChildProcess, execFileSync, spawn } from 'child_process';
import { once } from 'events';
import * as fs from 'fs';
import * as net from 'net';
import * as os from 'os';
import * as path from 'path';
import type { AgentSession } from '@m-control/contracts';
import { type HubStatus, askHub } from '@m-control/core';
import { openStream } from '@m-control/test-support';
import { describe, expect, it, onTestFinished } from 'vitest';
import {
  type Box,
  WINDOWS,
  end,
  isAlive,
  newBox,
  signIn,
  until,
  useHubBuild,
} from './hub-sandbox';

/**
 * The sessions of Claude Code in a real hub, that `mctl` has started. Claude Code itself is made up: a
 * file in a throwaway home, for a process that really runs. On Windows this is the only proof that the
 * helper for the start times works, starts without a window and ends with its hub.
 */

useHubBuild();

const LIMIT = 120_000;
/** Starting PowerShell takes seconds, and the hub gives it a minute. */
const HELPER_MS = 60_000;
/** In the folder, the title and the content of every session. None of it may get into a log. */
const MARK = 'zebra';

/** One PowerShell for one question. On Windows only. */
const ask = (command: string) =>
  execFileSync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-Command', command],
    {
      encoding: 'utf-8',
      windowsHide: true,
      // As in a hub that was started from PowerShell 7: the module path breaks 5.1.
      env: Object.fromEntries(
        Object.entries(process.env).filter(
          ([key]) => !/^psmodulepath$/i.test(key)
        )
      ),
    }
  ).trim();
const QUIET = '-ErrorAction SilentlyContinue';

/** The start time as the system tells it, and as Claude Code writes it. Empty: nobody has the PID. */
function startOf(pid: number): string {
  if (WINDOWS)
    return ask(
      `$p = Get-Process -Id ${pid} ${QUIET}; if ($p) { $p.StartTime.ToFileTimeUtc() }; exit 0`
    );
  const stat = fs.readFileSync(`/proc/${pid}/stat`, 'utf-8');
  return stat.slice(stat.lastIndexOf(')') + 2).split(' ')[19];
}

/** Every PowerShell that the hub has started. */
const powershellsOf = (hub: HubStatus) =>
  ask(
    `Get-CimInstance Win32_Process -Filter "ParentProcessId=${hub.pid} AND Name='powershell.exe'" | ForEach-Object { $_.ProcessId }`
  )
    .split(/\s+/)
    .filter(Boolean)
    .map(Number);

/** Claude Code, as far as a hub can see it. */
async function newClaude(config: string) {
  const child: ChildProcess = spawn(
    process.execPath,
    ['-e', 'setTimeout(() => {}, 9e4)'],
    { stdio: 'ignore' }
  );
  await once(child, 'spawn');
  const kill = async () => {
    if (child.exitCode !== null || child.signalCode !== null) return;
    child.kill('SIGKILL');
    await once(child, 'exit');
  };
  onTestFinished(kill);
  const pid = child.pid as number;
  const procStart = startOf(pid);
  const folder = path.join(config, 'sessions');
  fs.mkdirSync(folder, { recursive: true });
  // Nobody may open this one.
  fs.writeFileSync(path.join(folder, `${pid}.abc.key`), MARK);
  const project = path.join(config, 'projects', `${MARK}-shop`);
  return {
    pid,
    kill,
    /** One line more in the log of the chat, with a marked text in all that nobody may take. */
    writes: (type: 'user' | 'assistant', stop_reason?: string) => {
      fs.mkdirSync(project, { recursive: true });
      fs.appendFileSync(
        path.join(project, `${MARK}-session.jsonl`),
        `${JSON.stringify({
          type,
          timestamp: new Date().toISOString(),
          credential: `${MARK}-token`,
          cwd: `${MARK}-shop`,
          message: {
            role: type,
            stop_reason,
            content: [{ type: 'text', text: `${MARK} text` }],
          },
        })}\n`
      );
    },
    /** Its file can never be read. */
    breaks: () => fs.writeFileSync(path.join(folder, `${pid}.json`), '{'),
    /** As Claude Code does it: the file is emptied, and then written. */
    says: (change: Record<string, unknown>) =>
      fs.writeFileSync(
        path.join(folder, `${pid}.json`),
        JSON.stringify({
          pid,
          sessionId: `${MARK}-session`,
          cwd: path.join(config, `${MARK}-shop`),
          entrypoint: 'cli',
          name: `${MARK} title`,
          nameSource: 'user',
          token: `${MARK}-token`,
          procStart,
          statusUpdatedAt: Date.now(),
          ...change,
        })
      ),
  };
}
const configOf = (box: Box) => path.join(box.home, '.claude');

/** The list of Claude Code in the user config of this box. */
function writeProfiles(box: Box, profiles: { label?: string; dir?: string }[]) {
  const file = path.join(box.home, '.m-control', 'config.json');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(
    file,
    JSON.stringify({ configVersion: 1, agents: { claude: { profiles } } })
  );
}

/** A client of the hub on this machine, that keeps the sessions as a page does. */
async function follow(state: string, { port }: HubStatus) {
  const stream = openStream(port);
  onTestFinished(() => stream.leave());
  await stream.hello(await signIn(state, port));
  const all = () => {
    const sessions = new Map<string, AgentSession>();
    for (const message of stream.got) {
      if (message.type === 'snapshot')
        for (const session of message.sessions)
          sessions.set(session.id, session);
      if (message.type === 'changed' && message.topic === 'sessions')
        sessions.set(message.entity.id, message.entity);
      if (message.type === 'gone') sessions.delete(message.id);
    }
    return [...sessions.values()];
  };
  return {
    /** Until there are so many, and each is like this. By the label of their profile. */
    seesAll: async (
      count: number,
      change: Partial<AgentSession>,
      limitMs?: number
    ) => {
      const keys = Object.keys(change) as (keyof AgentSession)[];
      const found = await until(
        `there are ${count} sessions like ${JSON.stringify(change)}`,
        () => {
          const sessions = all();
          return (
            sessions.length === count &&
            sessions.every((one) =>
              keys.every((key) => one[key] === change[key])
            ) &&
            sessions
          );
        },
        limitMs
      );
      return new Map(found.map(({ profile, id }) => [profile, id]));
    },
    /** Every message that came. */
    got: stream.got,
    all,
    /** Until there is one session, and it is like this. */
    sees: (change: Partial<AgentSession>, limitMs?: number) =>
      until(
        `the one session is ${JSON.stringify(change)}`,
        () => {
          const [session, ...more] = all();
          return (
            more.length === 0 &&
            session &&
            Object.entries(change).every(
              ([key, value]) => session[key as keyof AgentSession] === value
            ) &&
            session
          );
        },
        limitMs
      ),
  };
}
/** A path whose reader waits for ever: a pipe into which nobody writes. */
async function whatNeverAnswers(box: Box): Promise<string> {
  if (!WINDOWS) {
    const pipe = path.join(box.work, 'never');
    execFileSync('mkfifo', [pipe]);
    return pipe;
  }
  const pipe = `\\\\.\\pipe\\m-control-never-${process.pid}-${Date.now()}`;
  const server = net.createServer((socket) => socket.on('error', () => {}));
  server.listen(pipe);
  await once(server, 'listening');
  onTestFinished(() => void server.close());
  return pipe;
}
const logOf = (box: Box, event: string) =>
  box.logLines().filter((line) => line.event === event);

describe('the sessions of Claude Code', { timeout: LIMIT }, () => {
  it('are shown, change and end, and nothing of them is in the log', async () => {
    const box = newBox();
    const hub = await box.started();
    const client = await follow(box.state, hub);
    expect(client.all()).toEqual([]);

    const claude = await newClaude(configOf(box));
    claude.says({ status: 'idle' });
    const first = await client.sees({ status: 'idle' });
    expect(first).toMatchObject({
      agent: 'claude',
      surface: 'terminal',
      project: `${MARK}-shop`,
      title: `${MARK} title`,
      sensitivity: 'local-only',
    });
    await client.sees({ status: 'idle', verified: true }, HELPER_MS);
    claude.says({ status: 'waiting', waitingFor: 'permission prompt' });
    await client.sees({ status: 'awaiting-permission', verified: true });
    claude.says({ status: 'busy' });
    await client.sees({ status: 'working', verified: true });

    // A demo next to it has none of it, and does not look for any.
    const { status, stderr } = await box.mctl(['hub', 'start', '--demo']);
    expect(status, stderr).toBe(0);
    const demo = await askHub(box.demo, 'status');
    if (demo.outcome !== 'answered') throw new Error('The demo does not run');
    const other = await follow(box.demo, demo.status);
    await until('the demo has sessions', () => other.all().length > 0);
    expect(other.all().map(({ id }) => id)).not.toContain(first.id);
    const events = box.logLines(box.demo).map(({ event }) => event);
    expect(events).not.toContain('claude-folder');
    expect(events).not.toContain('start-times');

    // The turn ends, and only the log says how.
    claude.writes('user');
    claude.writes('assistant', 'end_turn');
    claude.says({ status: 'idle' });
    await client.sees({ status: 'done', verified: true });
    claude.says({ status: 'busy' });
    await client.sees({ status: 'working', verified: true });

    // Its file stays, and still says that it works.
    await claude.kill();
    expect(await client.sees({ status: 'ended' })).toMatchObject({
      id: first.id,
      project: `${MARK}-shop`,
    });

    expect((await box.mctl(['hub', 'stop'])).status).toBe(0);
    const log = JSON.stringify([box.logLines(), box.logLines(box.demo)]);
    expect(log).not.toContain(MARK);
    expect(JSON.stringify([client.got, other.got])).not.toContain(
      `${MARK} text`
    );
    expect(JSON.stringify([client.got, other.got])).not.toContain(
      `${MARK}-token`
    );
    expect(logOf(box, 'claude-folder')).toMatchObject([{ is: 'home' }]);
    expect(logOf(box, 'stopped')).toHaveLength(1);
    expect(logOf(box, 'source-failed')).toEqual([]);
  });

  it('of two profiles are two sessions with their labels, and the same ones under other labels', async () => {
    const box = newBox();
    const dir = path.join(box.home, `${MARK}-work`);
    writeProfiles(box, [{ label: `${MARK} work`, dir }]);
    // The folder comes after the hub.
    const first = await follow(box.state, await box.started());
    for (const config of [configOf(box), dir])
      (await newClaude(config)).says({ status: 'busy' });
    const ids = await first.seesAll(2, { status: 'working' });
    expect([...ids.keys()].sort()).toEqual([null, `${MARK} work`].sort());
    // Only a start time keeps an id over a restart, and the helper on Windows needs a while.
    const known = await first.seesAll(2, { verified: true }, HELPER_MS);
    expect((await box.mctl(['hub', 'stop'])).status).toBe(0);

    writeProfiles(box, [
      { label: `${MARK} private` },
      { label: `${MARK} client`, dir: `${dir}${path.sep}` },
    ]);
    const second = await follow(box.state, await box.started());
    const renamed = await second.seesAll(2, { verified: true }, HELPER_MS);
    expect(renamed).toEqual(
      new Map([
        [`${MARK} private`, known.get(null)],
        [`${MARK} client`, known.get(`${MARK} work`)],
      ])
    );

    expect((await box.mctl(['hub', 'stop'])).status).toBe(0);
    expect(
      logOf(box, 'claude-folder').map(({ source, is }) => [source, is])
    ).toEqual([
      ['claude', 'home'],
      ['claude-1', 'config'],
      ['claude', 'home'],
      ['claude-2', 'config'],
    ]);
    expect(JSON.stringify(box.logLines())).not.toContain(MARK);
  });

  it('of the folder of CLAUDE_CONFIG_DIR are missing when no profile has it, and mctl says so', async () => {
    const box = newBox();
    const work = path.join(box.home, `${MARK}-work`);
    const third = path.join(box.home, `${MARK}-third`);
    writeProfiles(box, [{ dir: work }]);
    for (const dir of [work, third]) fs.mkdirSync(dir);
    const said = /http:[^]*CLAUDE_CONFIG_DIR[^]*are not shown/;
    const start = async (named: string) => {
      const extra = { CLAUDE_CONFIG_DIR: named };
      const { status, stdout, stderr } = await box.mctl(['hub', 'start'], {
        extra,
      });
      expect(status, stderr).toBe(0);
      return stdout;
    };
    const first = await start(third);
    expect(first).toMatch(said);
    // From a terminal without the variable, and from a start that finds it running.
    const { stdout } = await box.mctl(['hub', 'status']);
    expect(stdout).toContain('CLAUDE_CONFIG_DIR');
    expect((await box.mctl(['hub', 'start'])).stdout).toMatch(said);
    expect(logOf(box, 'claude-folder-not-read')).toHaveLength(1);
    expect(first + stdout + JSON.stringify(box.logLines())).not.toContain(
      `${MARK}-third`
    );
    await box.mctl(['hub', 'stop']);

    // By another path to a folder that the list has.
    const link = path.join(box.home, 'link');
    fs.symlinkSync(work, link, 'junction');
    expect(await start(link)).not.toContain('CLAUDE_CONFIG_DIR');
  });

  it('are read next to one whose file hangs, and the hub stops all the same', async () => {
    const box = newBox();
    const never = await whatNeverAnswers(box);
    const hub = await box.started({
      TRIAL_FAULT: 'hanging-file',
      TRIAL_NEVER: never,
    });
    const client = await follow(box.state, hub);
    const [one, other] = [
      await newClaude(configOf(box)),
      await newClaude(configOf(box)),
    ];
    one.says({ status: 'busy', name: 'one' });
    other.says({ status: 'busy', name: 'other' });
    await client.seesAll(2, { status: 'working' });

    fs.writeFileSync(box.inState('hangs'), `${one.pid}.json`);
    const sees = (title: string, status: AgentSession['status']) =>
      until(
        `${title} is ${status}`,
        () =>
          client.all().some((s) => s.title === title && s.status === status),
        30_000
      );
    await sees('one', 'stale');
    other.says({
      status: 'waiting',
      waitingFor: 'permission prompt',
      name: 'other',
    });
    await sees('other', 'awaiting-permission');
    expect(logOf(box, 'source-failed')).toEqual([]);

    const stop = await box.mctl(['hub', 'stop']);
    // What is ended by force is told on stderr.
    expect(stop).toMatchObject({ status: 0, stderr: '' });
    expect(logOf(box, 'stopped')).toHaveLength(1);
    expect(logOf(box, 'stop-too-slow')).toEqual([]);
  });

  it('are not read any more by a hub that stops', async () => {
    const box = newBox();
    // Its stop takes the whole 5 seconds, and a hub reads once a second.
    await box.started({ TRIAL_FAULT: 'stuck' });
    const [before, after] = [
      await newClaude(configOf(box)),
      await newClaude(configOf(box)),
    ];
    const notRead = () => logOf(box, 'session-not-read').map(({ pid }) => pid);
    before.breaks();
    await until('the log has the broken file', () => notRead().length > 0);
    const stop = box.mctl(['hub', 'stop']);
    await until('it stops', () => logOf(box, 'stopping').length > 0);
    after.breaks();
    expect((await stop).status).toBe(0);
    expect(logOf(box, 'stop-too-slow')).toHaveLength(1);
    expect(notRead()).toEqual([before.pid]);
  });

  it('of whoever runs the tests are never read by a hub of a test', async () => {
    const mine = fs.mkdtempSync(path.join(os.tmpdir(), 'mine-'));
    const before = process.env.CLAUDE_CONFIG_DIR;
    process.env.CLAUDE_CONFIG_DIR = mine;
    onTestFinished(() => {
      if (before === undefined) delete process.env.CLAUDE_CONFIG_DIR;
      else process.env.CLAUDE_CONFIG_DIR = before;
      fs.rmSync(mine, { recursive: true, force: true, maxRetries: 10 });
    });
    const box = newBox();
    const [real, ofTest] = [
      await newClaude(mine),
      await newClaude(configOf(box)),
    ];
    real.says({ status: 'busy' });
    ofTest.says({ status: 'idle' });
    const client = await follow(box.state, await box.started());
    // Both would come with the same read.
    await client.sees({ status: 'idle' });
  });

  it('are not read by a hub with a setting that it does not know, because it does not start', async () => {
    const box = newBox();
    const { status, stdout, stderr } = await box.mctl(['hub', 'start'], {
      extra: { M_CONTROL_START_TIMES: 'no' },
    });
    expect(status).not.toBe(0);
    expect(stdout + stderr).toContain('M_CONTROL_START_TIMES');
    expect(stdout + stderr).toContain('"off"');
  });
});

describe.runIf(WINDOWS)(
  'the helper for the start times on Windows',
  { timeout: LIMIT },
  () => {
    /** Until the hub says that it has one, and its PID. */
    const helperOf = (box: Box, nth = 1) =>
      until(
        `the log says ready for the time ${nth}`,
        () =>
          logOf(box, 'start-times').filter(({ is }) => is === 'ready')[nth - 1]
            ?.helper as number | undefined,
        HELPER_MS
      );
    /**
     * One that is left behind lives for ever, so the limit only ends the test: the promise is "some seconds".
     * Windows gives a PID to another program at once, so the start time has to be the same.
     */
    const isGone = (pid: number, start: string) =>
      until(
        `the helper ${pid} is gone`,
        () => !isAlive(pid) || startOf(pid) !== start
      );
    /**
     * Stops the hub, which has 5 s for that with and without a helper. How long it took is only printed:
     * a comparison would measure the runner. That a stop waits for no helper is in start-times.test.ts.
     */
    const stops = async (box: Box, what: string) => {
      expect((await box.mctl(['hub', 'stop'])).status).toBe(0);
      const [from, to] = ['stopping', 'stopped'].map((event) => {
        const lines = logOf(box, event);
        expect(lines).toHaveLength(1);
        return Date.parse(String(lines[0].time));
      });
      console.log(`The stop of a hub ${what} a helper took ${to - from} ms.`);
    };

    it('starts with the first session, has no window, and ends with its hub', async () => {
      const box = newBox();
      const hub = await box.started();
      const client = await follow(box.state, hub);
      // W1: a hub without a session has started nothing.
      expect(powershellsOf(hub)).toEqual([]);
      expect(logOf(box, 'start-times')).toEqual([]);

      const claude = await newClaude(configOf(box));
      claude.says({ status: 'busy' });
      await client.sees({ status: 'working', verified: true }, HELPER_MS);
      const helper = await helperOf(box);
      expect(powershellsOf(hub)).toEqual([helper]);
      // W2.
      const [window, bytes] = ask(
        `$p = Get-Process -Id ${helper}; $p.MainWindowHandle; $p.WorkingSet64`
      ).split(/\s+/);
      expect(window).toBe('0');
      // The budget of the design, which was a guess.
      const megabytes = Number(bytes) / 1024 / 1024;
      expect(megabytes).toBeLessThan(150);
      console.log(`The helper has ${megabytes.toFixed(0)} MB.`);

      // W3.
      const start = startOf(helper);
      await stops(box, 'with');
      await isGone(helper, start);

      // W4, and the file was there before the hub this time.
      const second = await box.started();
      const again = await helperOf(box, 2);
      const secondStart = startOf(again);
      expect(powershellsOf(second)).toEqual([again]);
      await end(box.state, second.pid);
      await isGone(again, secondStart);
    });

    it('is one for three profiles, and every session is verified', async () => {
      const box = newBox();
      const dirs = [1, 2].map((n) => path.join(box.home, `${MARK}-${n}`));
      writeProfiles(
        box,
        dirs.map((dir, i) => ({ label: `${i}`, dir }))
      );
      for (const config of [configOf(box), ...dirs])
        (await newClaude(config)).says({ status: 'busy' });
      const hub = await box.started();
      const client = await follow(box.state, hub);
      await client.seesAll(3, { verified: true }, HELPER_MS);
      expect(powershellsOf(hub)).toEqual([await helperOf(box)]);
      const { length } = client.got;
      // Of a reading that has only got newer a page hears every 5 s, and of one without a start time at once.
      // So these three stand for some five reads of each.
      await until('the reading goes on', () => client.got.length > length + 2);
      const said = client.got
        .slice(length)
        .flatMap((m) =>
          m.type === 'changed' && m.topic === 'sessions' ? [m.entity] : []
        );
      expect(said.every(({ verified }) => verified)).toBe(true);
    });

    it('is not started when it is turned off, and the sessions are probable', async () => {
      const box = newBox();
      const claude = await newClaude(configOf(box));
      claude.says({ status: 'busy' });
      const hub = await box.started({ M_CONTROL_START_TIMES: 'off' });
      const client = await follow(box.state, hub);
      await client.sees({ status: 'working', verified: false });
      expect(logOf(box, 'start-times')).toMatchObject([{ is: 'off' }]);
      expect(powershellsOf(hub)).toEqual([]);
      await stops(box, 'without');
    });
  }
);
