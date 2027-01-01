import { spawn } from 'child_process';
import * as fs from 'fs';
import * as net from 'net';
import * as path from 'path';
import { describe, expect, it } from 'vitest';
import {
  askHub,
  askHubForSecret,
  hubRecordFile,
  openHubChannel,
} from '@m-control/core';
import {
  type Box,
  WINDOWS,
  bystander,
  get,
  hang,
  isHubAlive,
  newBox,
  stranger,
  until,
  useHubBuild,
  writeRecord,
} from './hub-sandbox';

/**
 * `mctl` believes only its own hub (B-118): the hub proves itself with every answer, and a
 * program that has taken its names cannot. That another user cannot read the proof is a fact
 * about the system. It was tried once with two users on Windows, and is not repeated here.
 */

useHubBuild();

const LIMIT = 120_000;

const recordOf = (box: Pick<Box, 'state'>) =>
  JSON.parse(fs.readFileSync(hubRecordFile(box.state), 'utf-8'));

/** What the channel answers to a command, with everything in it. */
function rawAnswer(box: Pick<Box, 'state'>, command: string) {
  const channel = openHubChannel(box.state);
  return new Promise<Record<string, unknown>>((resolve, reject) => {
    let received = '';
    const socket = net.connect(channel.address, () =>
      socket.write(`${JSON.stringify({ command })}\n`)
    );
    socket.on('data', (chunk) => (received += chunk));
    socket.on('error', reject);
    socket.on('close', () => resolve(JSON.parse(received)));
  }).finally(channel.close);
}

/** What a running hub of this copy would say, with a process that is not the hub. */
const asAHub = (box: Box, pid: number) => ({
  phase: 'running',
  version: '6.6.6-stranger',
  kind: 'checkout',
  root: box.rootOf('one'),
  pid,
  port: 6666,
  since: '2026-01-01T00:00:00.000Z',
  logFault: null,
  credential: 'made-up',
  code: 'made-up',
});

const COMMANDS = ['status', 'start', 'stop', 'open'];
const LOST = 'Another program has taken the place of your hub';
const EITHER = 'It is one of these';

// Most of the time goes into the seconds that `mctl` gives a program to prove itself.
describe.concurrent('at the same time', { timeout: LIMIT }, () => {
  describe('the hub', { timeout: LIMIT }, () => {
    it('has a new proof at each start, in its record and in every answer', async ({
      onTestFinished,
    }) => {
      const box = newBox(onTestFinished);
      // Somebody made it readable for all, and the hub did not come from a clean stop.
      writeRecord(box, { pid: 1 });
      if (!WINDOWS) fs.chmodSync(hubRecordFile(box.state), 0o644);
      await box.started();
      const { proof } = recordOf(box);
      expect(proof).toMatch(/^[\w-]{43}$/);
      if (!WINDOWS) {
        expect(fs.statSync(hubRecordFile(box.state)).mode & 0o777).toBe(0o600);
      }
      for (const command of ['status', 'credential', 'code', 'restart']) {
        expect((await rawAnswer(box, command)).proof, command).toBe(proof);
      }
      expect((await rawAnswer(box, 'stop')).proof).toBe(proof);
      expect(fs.existsSync(hubRecordFile(box.state))).toBe(false);
      await box.started();
      expect(recordOf(box).proof).not.toBe(proof);
    });

    it('gives the proof to nobody else', async ({ onTestFinished }) => {
      const box = newBox(onTestFinished);
      const outputs = [await box.mctl(['hub', 'start'])];
      const { proof } = recordOf(box);
      const hub = await box.status();
      expect(hub).toMatchObject({ phase: 'running' });
      expect(hub).not.toHaveProperty('proof');
      const secret = await askHubForSecret(box.state, 'code');
      expect(secret).toMatchObject({ outcome: 'answered' });
      const { port } = hub ?? { port: null };
      const web = [
        await get(port, '/api/health'),
        await get(port, '/api/none'),
      ];
      for (const command of ['status', 'start', 'stop']) {
        outputs.push(await box.mctl(['hub', command]));
      }
      outputs.push(await box.mctl(['hub', 'status']));
      const files = fs
        .readdirSync(box.state, { recursive: true, encoding: 'utf-8' })
        .map((name) => box.inState(name))
        .filter((file) => fs.statSync(file).isFile())
        .map((file) => fs.readFileSync(file, 'utf-8'));
      expect(files.join('')).toContain('stopped');
      expect(JSON.stringify([outputs, web, hub, secret, files])).not.toContain(
        proof
      );
    });

    it('writes its record again when it is deleted, cut off or replaced', async ({
      onTestFinished,
    }) => {
      const box = newBox(onTestFinished);
      const { pid } = await box.started();
      const file = hubRecordFile(box.state);
      const before = fs.readFileSync(file, 'utf-8');
      for (const spoil of [
        () => fs.rmSync(file),
        () => fs.writeFileSync(file, before.slice(0, 20)),
        () => writeRecord(box, { pid: 1, proof: 'of somebody else' }),
      ]) {
        spoil();
        const { status, stderr } = await box.mctl(['hub', 'status']);
        expect({ status, stderr }).toEqual({ status: 0, stderr: '' });
        expect(fs.readFileSync(file, 'utf-8')).toBe(before);
      }
      fs.rmSync(file);
      const stop = await box.mctl(['hub', 'stop']);
      expect(stop).toMatchObject({ status: 0, stderr: '' });
      expect(await isHubAlive(box.state, pid)).toBe(false);
      expect(fs.existsSync(file)).toBe(false);
    });

    it('leaves no record when somebody else has the channel', async ({
      onTestFinished,
    }) => {
      const box = newBox(onTestFinished);
      await stranger(box, onTestFinished, { has: ['channel'] });
      const file = `${box.rootOf('one')}/apps/hub/dist/bundle/index.js`;
      const child = spawn(process.execPath, [file], {
        env: box.env,
        stdio: 'ignore',
      });
      onTestFinished(() => void child.kill('SIGKILL'));
      const code = await new Promise((resolve) => child.once('exit', resolve));
      expect(code).toBe(3);
      expect(fs.existsSync(hubRecordFile(box.state))).toBe(false);
    });

    it('answers an older mctl as before', async ({ onTestFinished }) => {
      const box = newBox(onTestFinished);
      const hub = await box.started();
      // What an older one reads: these fields in the answers, and these in the record.
      expect(await rawAnswer(box, 'status')).toMatchObject(hub);
      const { pid, version, root, since } = hub;
      expect(recordOf(box)).toMatchObject({ pid, version, root, since });
      expect(await rawAnswer(box, 'stop')).toMatchObject({
        ...hub,
        phase: 'stopping',
      });
      // The system closes this connection before it takes the last name and the process away:
      // 9 ms apart, seen once in nine runs under load. Every mctl waits for both, 10 s at most.
      await until(
        `hub ${pid} has ended`,
        async () => !(await isHubAlive(box.state, pid)),
        10_000
      );
      expect(box.logLines().at(-1)).toMatchObject({ event: 'stopped' });
    });
  });

  describe('a program in the place of the hub', { timeout: LIMIT }, () => {
    interface Case {
      record?: { pid: number; proof?: unknown };
      /** On top of what a running hub says. */
      says: object;
      /** That it can also be a hub of the user, and which process that would be. */
      either?: { pid?: number };
    }
    const cases = (mine: number): Record<string, Case> => ({
      'no record, and an answer like that of an older hub': {
        says: {},
        either: {},
      },
      'the record of a killed hub, and a made-up proof': {
        record: { pid: mine, proof: 'P'.repeat(43) },
        says: { proof: 'Q'.repeat(43) },
      },
      'the record of a killed hub, and no proof': {
        record: { pid: mine, proof: 'P'.repeat(43) },
        says: {},
        either: {},
      },
      'the record of an older hub, which it copies': {
        record: { pid: mine },
        says: {},
        either: { pid: mine },
      },
      'an empty proof on both sides': {
        record: { pid: mine, proof: '' },
        says: { proof: '' },
        either: { pid: mine },
      },
    });

    it.for(Object.keys(cases(0)))(
      'is reported and left alone: %s',
      async (name, { onTestFinished }) => {
        const box = newBox(onTestFinished);
        const { pid, lives } = bystander(onTestFinished);
        const { record, says, either } = cases(pid)[name];
        if (record) writeRecord(box, record);
        // It names a process of the user, and has the name of that process.
        const other = await stranger(box, onTestFinished, {
          answer: { ...asAHub(box, pid), ...says },
          has: ['channel', 'lock', `process-${pid}`],
        });
        // On Linux the system shows whose the lock is. Here it is somebody else's.
        const extra = other.foreign;
        const results = COMMANDS.map(async (command) => {
          const { status, stdout, stderr } = await box.mctl(['hub', command], {
            extra,
          });
          expect({ status, stdout }, command).toEqual({
            status: 1,
            stdout: '',
          });
          expect(fs.existsSync(box.inState('open.html'))).toBe(false);
          // Windows never shows that it is no hub of the user.
          expect(stderr).toContain(either || WINDOWS ? EITHER : LOST);
          expect(stderr).toContain('another user of this computer');
          expect(stderr).toContain('has ended nothing');
          expect(stderr).toContain(box.state);
          expect(stderr.includes('Nothing was started')).toBe(
            command === 'start'
          );
          expect(stderr).not.toMatch(/6\.6\.6|6666|runs already/);
          // The process only when the record can be that of an older hub.
          expect(stderr.includes(`process ${pid}`)).toBe(
            either?.pid !== undefined
          );
          if (either) expect(stderr).toContain('from before this version');
        });
        await Promise.all(results);
        // Each asks again for one second, with 20 ms in between, and not until it gives up on a hub.
        expect(other.asked().length).toBeLessThan(COMMANDS.length * 60);
        for (const what of ['credential', 'code'] as const) {
          const answer = await askHubForSecret(box.state, what);
          expect(answer.outcome).toBe('foreign');
          expect(JSON.stringify(answer)).not.toContain('made-up');
        }
        expect(new Set(other.asked())).toEqual(new Set(['status']));
        expect(lives()).toBe(true);
        expect(other.lives()).toBe(true);
        expect(box.logLines()).toEqual([]);
        // What the message says works.
        await other.leave();
        await box.started();
      }
    );

    it.skipIf(WINDOWS)(
      'can be a hub of an administrator, when this user may not talk to it',
      async ({ onTestFinished }) => {
        const box = newBox(onTestFinished);
        const { foreign } = await stranger(box, onTestFinished);
        // As for the channel of root. The tests can run as root themselves, who may do it all.
        const trap = path.join(box.work, 'denied.js');
        fs.writeFileSync(
          trap,
          `const net = require('net'), { connect } = net;
           net.connect = (address) => {
             if (!address.endsWith('hub.sock')) return connect(address);
             const socket = new net.Socket();
             process.nextTick(() => socket.destroy(Object.assign(new Error('EACCES'), { code: 'EACCES' })));
             return socket;
           };`
        );
        const extra = {
          NODE_OPTIONS: `${foreign.NODE_OPTIONS} --require "${trap}"`,
        };
        for (const command of ['status', 'stop']) {
          const { status, stderr } = await box.mctl(['hub', command], {
            extra,
          });
          expect(status).toBe(1);
          expect(stderr).toContain('started as administrator');
          expect(stderr).toContain('has ended nothing');
          expect(stderr).not.toContain('Sign that user out');
        }
      }
    );

    it('is no hub that hangs, when it only has the lock and says nothing', async ({
      onTestFinished,
    }) => {
      const box = newBox(onTestFinished);
      const { pid, lives } = bystander(onTestFinished);
      // The hub was killed. On Linux its process id belongs to a process of the user now: only
      // there the system shows that this process does not have the lock.
      writeRecord(box, { pid: WINDOWS ? 2 ** 30 : pid, proof: 'P' });
      const { foreign: extra, lives: isThere } = await stranger(
        box,
        onTestFinished,
        { has: ['lock', `process-${pid}`] }
      );
      const results = COMMANDS.map(async (command) => {
        const { status, stdout, stderr } = await box.mctl(['hub', command], {
          extra,
        });
        expect({ status, stdout }, command).toEqual({ status: 1, stdout: '' });
        // On Windows, a hub of the user that froze very early looks the same.
        expect(stderr).toContain(WINDOWS ? EITHER : LOST);
        expect(stderr.includes('A hub of yours that hangs')).toBe(WINDOWS);
        expect(stderr).not.toContain(`process ${pid}`);
        expect(stderr).not.toContain('A hub runs');
      });
      await Promise.all(results);
      expect(lives()).toBe(true);
      expect(isThere()).toBe(true);
    });
  });

  describe(
    'a real hub is never called another program',
    { timeout: LIMIT },
    () => {
      it('when it starts and stops while mctl asks again and again', async ({
        onTestFinished,
      }) => {
        const box = newBox(onTestFinished);
        fs.mkdirSync(box.state, { recursive: true });
        const seen = new Set<string>();
        let done = false;
        const ask = async (what: () => Promise<string>) => {
          while (!done) seen.add(await what());
        };
        const watchers = [
          ...[1, 2, 3, 4].map(() =>
            ask(async () => (await askHub(box.state, 'status')).outcome)
          ),
          ask(async () => (await askHubForSecret(box.state, 'code')).outcome),
          ask(async () => (await box.mctl(['hub', 'status'])).stderr),
        ];
        for (let i = 0; i < 6; i++) {
          await box.started();
          // Its record disappears at any moment.
          fs.rmSync(hubRecordFile(box.state), { force: true });
          const { status, stderr } = await box.mctl(['hub', 'stop']);
          expect({ status, stderr }).toEqual({ status: 0, stderr: '' });
        }
        done = true;
        await Promise.all(watchers);
        // 'refused' when a secret was asked for just as it started or stopped.
        seen.delete('refused');
        expect([...seen].sort()).toEqual(['', 'answered', 'nobody']);
      });

      it('when its record is gone and it cannot write it again', async ({
        onTestFinished,
      }) => {
        const box = newBox(onTestFinished);
        const { pid } = await box.started();
        const file = hubRecordFile(box.state);
        // In its place something that nobody can write as a file, not even root.
        fs.rmSync(file);
        fs.mkdirSync(file);
        for (const command of COMMANDS) {
          const { status, stderr } = await box.mctl(['hub', command]);
          expect(status, command).toBe(1);
          expect(stderr).not.toMatch(/It is not your hub|No hub of yours/);
          expect(stderr).toContain('cannot write hub.json');
          if (WINDOWS) expect(stderr).toContain(EITHER);
          else {
            expect(stderr).toContain('Most likely this is your own hub');
            expect(stderr).toContain(`kill ${pid}`);
          }
        }
        const faults = () =>
          box.logLines().filter(({ event }) => event === 'record-not-written');
        expect(faults()).toHaveLength(1);
        // What the message says works.
        fs.rmSync(file, { recursive: true });
        expect((await box.mctl(['hub', 'status'])).status).toBe(0);
        expect((await box.status())?.pid).toBe(pid);
        expect(faults()).toHaveLength(1);
        // The next fault is a new one, so it is told again, and once.
        fs.rmSync(file);
        fs.mkdirSync(file);
        await rawAnswer(box, 'status');
        await rawAnswer(box, 'status');
        expect(faults()).toHaveLength(2);
      });

      it('when it hangs, with a record or, on Linux, without one', async ({
        onTestFinished,
      }) => {
        const box = newBox(onTestFinished);
        await box.started();
        await hang(box);
        const { stderr } = await box.mctl(['hub', 'status']);
        expect(stderr).toContain('A hub runs, but it does not answer');
        if (WINDOWS) return;
        fs.rmSync(hubRecordFile(box.state));
        const again = await box.mctl(['hub', 'status']);
        expect(again.stderr).toBe(stderr);
      });
    }
  );
});
