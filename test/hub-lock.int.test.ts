import { spawn } from 'child_process';
import * as fs from 'fs';
import * as net from 'net';
import { describe, expect, it, type TestContext } from 'vitest';
import {
  askHub,
  hubRecordFile,
  isHubProcess,
  openHubChannel,
} from '@m-control/core';
import {
  Box,
  WINDOWS,
  end,
  get,
  isAlive,
  newBox,
  until,
  useHubBuild,
} from './hub-sandbox';

/**
 * One hub per state folder, whatever happened before, and what `mctl` does with one that
 * hangs. The long waits are those of `mctl` itself, so these tests run next to each other.
 */

useHubBuild();

const LIMIT = 240_000;

/**
 * The hubs of this box that run now. An id alone says little: Windows gives the id of a hub
 * that has ended to the next process at once, so each has to prove that it is a hub.
 */
async function running(box: Box): Promise<number[]> {
  const pids: number[] = [];
  for (const pid of new Set(startedPids(box))) {
    const hub = await isHubProcess(box.state, pid);
    if (isAlive(pid) && !hub)
      console.log(`REUSED ${pid}, a hub that was ended before`);
    if (isAlive(pid) && hub) pids.push(pid);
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
  const [AT_ONCE, ROUNDS] = WINDOWS ? [4, 40] : [6, 12];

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
      await end(hub.pid);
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
      await end(hub?.pid as number);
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
      expect(isAlive(pid)).toBe(false);
    });

    it('is ended by force after 10 seconds, and the next one starts', async ({
      onTestFinished,
    }) => {
      const box = newBox(onTestFinished);
      const { pid } = await box.started();
      await hang(box);
      const { status, stdout, stderr, ms } = await box.mctl(['hub', 'stop']);
      expect(isAlive(pid)).toBe(false);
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
      expect(status).toBe(1);
      expect(stderr).toContain('Nothing was ended');
      expect(lives()).toBe(true);
      expect(isAlive(hub.pid)).toBe(true);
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
