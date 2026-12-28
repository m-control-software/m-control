import { spawn } from 'child_process';
import * as fs from 'fs';
import * as net from 'net';
import { describe, expect, it, type TestContext } from 'vitest';
import {
  askHub,
  hubRecordFile,
  isHubLockHeld,
  openHubChannel,
} from '@m-control/core';
import {
  Box,
  WINDOWS,
  end,
  get,
  isAlive,
  isHubAlive,
  newBox,
  until,
  useHubBuild,
} from './hub-sandbox';

/**
 * One hub per state folder, whatever happened before, and what `mctl` does with one that
 * hangs. The long waits are those of `mctl` itself, so these tests run next to each other.
 */

useHubBuild();

const LIMIT = 120_000;

/** The hubs of this box that run now. */
async function running(box: Box): Promise<number[]> {
  const pids: number[] = [];
  for (const pid of new Set(startedPids(box))) {
    if (await isHubAlive(box.state, pid)) pids.push(pid);
  }
  return pids;
}

/** One entry for each hub that ever began to run in this box. */
const startedPids = (box: Box) =>
  box
    .logLines()
    .filter((line) => line.event === 'started')
    .map((line) => line.pid as number);

/** Makes the hub run in circles. It accepts connections, and answers nothing. */
async function hang(box: Box): Promise<void> {
  const { port } = (await box.status()) ?? { port: null };
  await get(port, '/api/test/hang');
  await until('the hub hangs', async () => {
    const answer = await askHub(box.state, 'status', { limitMs: 200 });
    return answer.outcome === 'silent';
  });
}

describe('several starts at the same moment', { timeout: LIMIT }, () => {
  const [AT_ONCE, ROUNDS] = WINDOWS ? [3, 6] : [6, 12];

  // Without the lock, this fails on Linux in the first rounds: each hub finds the socket file
  // of the killed one, and removes the new file of another.
  it(`make one hub of ${AT_ONCE} processes that begin together (${ROUNDS} rounds)`, async () => {
    const box = newBox();
    fs.mkdirSync(box.state, { recursive: true });
    const hubFile = `${box.rootOf('one')}/apps/hub/dist/bundle/index.js`;
    for (let round = 1; round <= ROUNDS; round++) {
      const at = Date.now() + (WINDOWS ? 1500 : 700);
      const env = { ...box.env, TRIAL_AT: String(at) };
      const codes: (number | null)[] = [];
      for (let i = 0; i < AT_ONCE; i++) {
        spawn(process.execPath, [hubFile], { env, stdio: 'ignore' }).once(
          'exit',
          (code) => codes.push(code)
        );
      }
      const all = `round ${round}: all but one have ended`;
      await until(all, () => codes.length >= AT_ONCE - 1);
      const hub = await until('the hub runs', async () => {
        const now = await box.status();
        return now?.phase === 'running' ? now : undefined;
      });
      expect(codes, `round ${round}`).toEqual(Array(AT_ONCE - 1).fill(3));
      expect(await running(box)).toEqual([hub.pid]);
      expect(startedPids(box)).toHaveLength(round);
      await end(box.state, hub.pid);
    }
  });

  it(`leave one hub, also after a crash (${ROUNDS} rounds of ${AT_ONCE})`, async () => {
    const box = newBox();
    for (let round = 1; round <= ROUNDS; round++) {
      const results = await Promise.all(
        Array.from({ length: AT_ONCE }, () => box.mctl(['hub', 'start']))
      );
      const hub = await box.status();
      const where = `round ${round}: ${JSON.stringify(results)}`;
      // Everybody says the same, and it is true.
      for (const { status, stdout, stderr } of results) {
        expect({ status, stderr }, where).toEqual({ status: 0, stderr: '' });
        expect(stdout, where).toContain(`http://127.0.0.1:${hub?.port} `);
      }
      expect(await running(box), where).toEqual([hub?.pid]);
      expect(startedPids(box), where).toHaveLength(round);
      // Exactly one said that it has started it.
      expect(
        results.filter(({ stdout }) => stdout.startsWith('OK')),
        where
      ).toHaveLength(1);
      await end(box.state, hub?.pid as number);
      expect(fs.existsSync(hubRecordFile(box.state))).toBe(true);
    }
  });
});

describe.concurrent('at the same time', { timeout: LIMIT }, () => {
  describe('a hub that hangs', { timeout: LIMIT }, () => {
    it('is reported by status and start, as often as they are asked', async ({
      onTestFinished,
    }) => {
      const box = newBox(onTestFinished);
      const { pid } = await box.started();
      await hang(box);
      // On Windows a hung hub has only a few free ends of its pipe, and this takes them all.
      for (let i = 0; i < 8; i++) {
        const answer = await askHub(box.state, 'status', { limitMs: 200 });
        expect(answer.outcome).toBe('silent');
      }
      const { status, stderr, ms } = await box.mctl(['hub', 'status']);
      expect(status).toBe(1);
      expect(stderr).toContain('does not answer');
      expect(ms).toBeLessThan(8000);
      const start = await box.mctl(['hub', 'start']);
      expect(start.status).toBe(1);
      expect(start.stderr).toContain('does not answer');
      expect(isAlive(pid)).toBe(true);

      // And after all of that it can still be ended.
      const stop = await box.mctl(['hub', 'stop']);
      expect(stop.stderr).toContain('no clean stop');
      expect(stop.status).toBe(0);
      expect(await isHubAlive(box.state, pid)).toBe(false);
    });

    it('is ended by force after 10 seconds, and the next one starts', async ({
      onTestFinished,
    }) => {
      const box = newBox(onTestFinished);
      const { pid } = await box.started();
      await hang(box);
      const { status, stdout, stderr, ms } = await box.mctl(['hub', 'stop']);
      expect(await isHubAlive(box.state, pid)).toBe(false);
      expect({ status, stdout }).toEqual({ status: 0, stdout: '' });
      expect(stderr).toContain(`process ${pid} was ended by force`);
      expect(stderr).toContain('no clean stop');
      expect(ms).toBeGreaterThan(9000);
      expect(ms).toBeLessThan(20_000);

      const after = await box.mctl(['hub', 'status']);
      expect(after.stdout).toContain('did not stop cleanly');
      expect((await box.started()).pid).not.toBe(pid);
    });
  });

  describe('a hub that nobody can reach', { timeout: LIMIT }, () => {
    /** What status and start say, and that the hub is still there after it. */
    async function isNamed(box: Box): Promise<void> {
      for (const command of ['status', 'start']) {
        const { status, stdout, stderr, ms } = await box.mctl(['hub', command]);
        expect({ status, stdout }, command).toEqual({ status: 1, stdout: '' });
        expect(stderr, command).toContain('cannot be reached');
        expect(stderr, command).toContain('mctl hub stop');
        expect(ms, command).toBeLessThan(10_000);
      }
    }

    // Windows has no file for the channel, and keeps a folder that a process works in.
    it.skipIf(WINDOWS).for([
      ['the file of its channel', 'hub.sock'],
      ['its record too', 'hub.sock hub.json'],
      ['its whole folder', ''],
    ])(
      'because %s was deleted, is named and can be ended',
      async ([, files], { onTestFinished }) => {
        const box = newBox(onTestFinished);
        const { pid } = await box.started();
        for (const file of files.split(' ')) {
          fs.rmSync(box.inState(file), { recursive: true });
        }
        await isNamed(box);
        expect(isAlive(pid)).toBe(true);

        const { status, stderr } = await box.mctl(['hub', 'stop']);
        expect(stderr).toContain(`process ${pid} was ended by force`);
        expect(status).toBe(0);
        expect(isAlive(pid)).toBe(false);
        expect((await box.mctl(['hub', 'status'])).stdout).toContain(
          'No hub runs'
        );
        await box.started();
      }
    );

    /** Starts a hub that takes the lock and then stands still. */
    async function frozen(
      box: Box,
      fault: string,
      onTestFinished: TestContext['onTestFinished']
    ): Promise<number> {
      fs.mkdirSync(box.state, { recursive: true });
      const child = spawn(
        process.execPath,
        [`${box.rootOf('one')}/apps/hub/dist/bundle/index.js`],
        { env: { ...box.env, TRIAL_FAULT: fault }, stdio: 'ignore' }
      );
      onTestFinished(() => void child.kill('SIGKILL'));
      await until('it has the lock', () => isHubLockHeld(box.state));
      return child.pid as number;
    }

    it('because it froze before its record, is named and ended only when it is known', async ({
      onTestFinished,
    }) => {
      const box = newBox(onTestFinished);
      const pid = await frozen(box, 'frozen-early', onTestFinished);
      await isNamed(box);
      const { status, stderr } = await box.mctl(['hub', 'stop']);
      // Linux says who has the lock. On Windows nothing says which process it is.
      if (WINDOWS) {
        expect(status).toBe(1);
        expect(stderr).toContain('Nothing was ended');
        expect(isAlive(pid)).toBe(true);
      } else {
        expect(stderr).toContain(`process ${pid} was ended by force`);
        expect(status).toBe(0);
        expect(isAlive(pid)).toBe(false);
      }
    });

    it('because it froze right after its record, is ended by force', async ({
      onTestFinished,
    }) => {
      const box = newBox(onTestFinished);
      const pid = await frozen(box, 'frozen', onTestFinished);
      const { status, stderr } = await box.mctl(['hub', 'stop']);
      expect(stderr).toContain(`process ${pid} was ended by force`);
      expect(status).toBe(0);
      expect(isAlive(pid)).toBe(false);
    });

    it('is never what a healthy one looks like that starts or ends', async ({
      onTestFinished,
    }) => {
      const box = newBox(onTestFinished);
      fs.mkdirSync(box.state, { recursive: true });
      const seen = new Set<string>();
      let done = false;
      const watch = (async () => {
        while (!done) seen.add((await askHub(box.state, 'status')).outcome);
      })();
      for (let i = 0; i < 6; i++) {
        await box.started();
        const { status, stderr } = await box.mctl(['hub', 'stop']);
        expect({ status, stderr }).toEqual({ status: 0, stderr: '' });
      }
      done = true;
      await watch;
      expect([...seen].sort()).toEqual(['answered', 'nobody']);
    });
  });

  describe('a process that is not the hub', { timeout: LIMIT }, () => {
    /** A program of somebody else, which must live on. */
    function stranger(onTestFinished: TestContext['onTestFinished']): {
      pid: number;
      lives: () => boolean;
    } {
      const child = spawn(
        process.execPath,
        ['-e', 'setTimeout(() => {}, 9e4)'],
        {
          stdio: 'ignore',
        }
      );
      onTestFinished(() => void child.kill('SIGKILL'));
      const pid = child.pid as number;
      return { pid, lives: () => isAlive(pid) };
    }
    const record = (box: Box, pid: number) => {
      fs.mkdirSync(box.state, { recursive: true });
      const content = { pid, version: '1.2.3-dev', root: 'x', since: 'x' };
      fs.writeFileSync(hubRecordFile(box.state), JSON.stringify(content));
    };

    it('is left alone when it has the id of a hub that crashed', async ({
      onTestFinished,
    }) => {
      const box = newBox(onTestFinished);
      const { pid, lives } = stranger(onTestFinished);
      record(box, pid);
      const stop = await box.mctl(['hub', 'stop']);
      expect(stop.status).toBe(0);
      expect(stop.stdout).toContain('No hub runs');
      expect(lives()).toBe(true);
      // The next hub writes its own.
      const hub = await box.started();
      expect(
        JSON.parse(fs.readFileSync(hubRecordFile(box.state), 'utf-8'))
      ).toMatchObject({ pid: hub.pid });
      expect(lives()).toBe(true);
    });

    it('is left alone when a hung hub has a record that names it', async ({
      onTestFinished,
    }) => {
      const box = newBox(onTestFinished);
      const hub = await box.started();
      await hang(box);
      const { pid, lives } = stranger(onTestFinished);
      record(box, pid);
      const { status, stderr } = await box.mctl(['hub', 'stop']);
      expect(lives()).toBe(true);
      // Only Linux can tell who the hub is then.
      expect(status).toBe(WINDOWS ? 1 : 0);
      expect(stderr).toContain(
        WINDOWS ? 'Nothing was ended' : `process ${hub.pid} was ended by force`
      );
      expect(isAlive(hub.pid)).toBe(WINDOWS);
    });

    it('is left alone when something else has the channel', async ({
      onTestFinished,
    }) => {
      const box = newBox(onTestFinished);
      const { pid, lives } = stranger(onTestFinished);
      record(box, pid);
      const channel = openHubChannel(box.state);
      const sockets = new Set<net.Socket>();
      const server = net.createServer((socket) => {
        sockets.add(socket);
        socket.on('error', () => undefined);
      });
      onTestFinished(async () => {
        for (const socket of sockets) socket.destroy();
        await new Promise((resolve) => server.close(resolve));
        channel.close();
      });
      await new Promise<void>((resolve, reject) =>
        server.once('error', reject).listen(channel.address, resolve)
      );
      const { status, stderr } = await box.mctl(['hub', 'stop']);
      expect(status).toBe(1);
      expect(stderr).toContain('Nothing was ended');
      expect(lives()).toBe(true);
    });
  });

  describe('a hub that never answers', { timeout: LIMIT }, () => {
    it('is given up after 15 seconds, and nothing of it stays', async ({
      onTestFinished,
    }) => {
      const box = newBox(onTestFinished);
      const { status, stderr, ms } = await box.mctl(['hub', 'start'], {
        extra: { TRIAL_FAULT: 'never' },
      });
      expect(status).toBe(1);
      expect(stderr).toContain('within 15 seconds');
      expect(ms).toBeLessThan(25_000);
      if (!WINDOWS) {
        const left = fs
          .readdirSync('/proc')
          .filter((name) => /^\d+$/.test(name))
          .filter((name) => {
            try {
              return fs.readlinkSync(`/proc/${name}/cwd`) === box.state;
            } catch {
              return false;
            }
          });
        expect(left).toEqual([]);
      }
    });
  });

  describe('what is no command', { timeout: LIMIT }, () => {
    /** Sends a text to the channel, and gives what came back until it was closed. */
    const send = (box: Box, text: string): Promise<string> => {
      const channel = openHubChannel(box.state);
      return new Promise<string>((resolve, reject) => {
        const socket = net.connect(channel.address, () => socket.write(text));
        const timer = setTimeout(
          () => reject(new Error(`${text.slice(0, 20)}: not closed in 10 s`)),
          10_000
        );
        let received = '';
        socket.on('data', (chunk) => (received += chunk));
        socket.on('error', () => undefined);
        socket.on('close', () => {
          clearTimeout(timer);
          resolve(received.trim());
        });
      }).finally(channel.close);
    };

    it('changes nothing, and keeps nobody from being answered', async ({
      onTestFinished,
    }) => {
      const box = newBox(onTestFinished);
      const { pid } = await box.started();
      const unknown = '{"error":"UNKNOWN_COMMAND"}';
      const answers = Promise.all([
        send(box, 'half of a command'),
        send(box, ''),
        send(box, 'x'.repeat(5000)),
        ...['x', '{}', 'null', '[]', '5', '{"command":"restart"}'].map((text) =>
          send(box, `${text}\n`)
        ),
      ]);
      const { status, ms } = await box.mctl(['hub', 'status']);
      expect(status).toBe(0);
      expect(ms).toBeLessThan(3000);
      expect(await answers).toEqual(['', '', '', ...Array(6).fill(unknown)]);

      // Clients that leave before the answer.
      for (let i = 0; i < 20; i++) {
        const channel = openHubChannel(box.state);
        await new Promise<void>((resolve) => {
          const socket = net.connect(channel.address, () => {
            socket.write('{"command":"status"}\n');
            socket.destroy();
          });
          socket.on('error', () => undefined);
          socket.on('close', () => resolve());
        });
        channel.close();
      }
      expect((await box.status())?.pid).toBe(pid);
    });
  });
});
