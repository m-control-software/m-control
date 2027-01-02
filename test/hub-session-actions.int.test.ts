import { spawn } from 'child_process';
import { DatabaseSync } from 'node:sqlite';
import { createHash, randomUUID } from 'crypto';
import { once } from 'events';
import * as fs from 'fs';
import * as path from 'path';
import {
  type AgentSession,
  ROUTES,
  type Scope,
  type SessionActed,
} from '@m-control/contracts';
import { openStream } from '@m-control/test-support';
import { describe, expect, it, onTestFinished } from 'vitest';
import {
  type Box,
  get,
  newBox,
  secretOf,
  until,
  useHubBuild,
} from './hub-sandbox';

/**
 * Where the folder of a session goes in a real hub: to the helper that opens it, and nowhere else. The helper is
 * made up, in apps/hub/test/trial-hub.ts. The real one runs in scripts/smoke-front.mjs, on Windows.
 */

useHubBuild();

const LIMIT = 120_000;
/** In the name of the folder, and not in its last part, which every client gets as the project. */
const MARK = 'okapi';
const START = '134282370000000000';

const DEVICES: Record<string, { place: string; scopes: Scope[] }> = {
  here: { place: 'this-machine', scopes: ['status', 'content', 'control'] },
  'without control': { place: 'this-machine', scopes: ['status', 'content'] },
  elsewhere: { place: 'elsewhere', scopes: ['status', 'content', 'control'] },
};
const credentialOf = (name: string) => `mctl_${name.replaceAll(' ', '-')}`;

/** Devices as a hub has saved them, each with a credential that this test knows. */
function writeDevices(box: Box) {
  const cli = {
    client: 'cli',
    place: 'this-machine',
    scopes: ['status', 'content'],
    digest: null,
  };
  const others = Object.entries(DEVICES).map(([name, device]) => ({
    client: 'browser',
    ...device,
    digest: createHash('sha256').update(credentialOf(name)).digest('hex'),
  }));
  fs.mkdirSync(box.state, { recursive: true });
  fs.writeFileSync(
    box.inState('devices.json'),
    JSON.stringify({
      formatVersion: 1,
      hubId: randomUUID(),
      devices: [cli, ...others].map((entry) => ({
        id: randomUUID(),
        createdAt: '2026-12-30T08:00:00.000Z',
        ...entry,
      })),
    })
  );
}

/** Claude Code with one session, as far as a hub can see it. */
async function newSession(box: Box) {
  const child = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 9e4)'], {
    stdio: 'ignore',
  });
  await once(child, 'spawn');
  const kill = async () => {
    if (child.exitCode !== null || child.signalCode !== null) return;
    child.kill('SIGKILL');
    await once(child, 'exit');
  };
  onTestFinished(kill);
  const sessions = path.join(box.home, '.claude', 'sessions');
  const folder = path.join(box.home, MARK, 'shop');
  fs.mkdirSync(sessions, { recursive: true });
  const says = (status: string) =>
    fs.writeFileSync(
      path.join(sessions, `${child.pid}.json`),
      JSON.stringify({
        sessionId: 'chat-0001',
        cwd: folder,
        procStart: START,
        entrypoint: 'cli',
        statusUpdatedAt: Date.now(),
        status,
      })
    );
  says('busy');
  return { pid: child.pid, folder, kill, says };
}

/** Every file of the state folder that has the text, in whatever form it is written there. */
const filesWith = (folder: string, text: string) =>
  fs
    .readdirSync(folder, { recursive: true, encoding: 'utf-8' })
    .filter((name) => fs.lstatSync(path.join(folder, name)).isFile())
    .filter((name) => {
      const content = fs.readFileSync(path.join(folder, name));
      return ['utf-8', 'utf16le'].some((form) =>
        content.includes(Buffer.from(text, form as BufferEncoding))
      );
    });

describe('the window and the folder of a session', { timeout: LIMIT }, () => {
  it('are for a browser of this machine, and the folder gets to the helper alone', async () => {
    const box = newBox();
    writeDevices(box);
    const given = path.join(box.home, 'given');
    const hub = await box.started({
      // No PowerShell: whose process it is does not matter here.
      M_CONTROL_START_TIMES: 'off',
      TRIAL_WINDOWS: given,
    });
    const toHelper = () =>
      fs.existsSync(given)
        ? fs
            .readFileSync(given, 'utf-8')
            .trim()
            .split('\n')
            .map((line) => JSON.parse(line))
        : [];
    const session = await newSession(box);

    const stream = openStream(hub.port);
    onTestFinished(() => stream.leave());
    await stream.hello(credentialOf('here'));
    const sees = (status: AgentSession['status']) =>
      until(`the session is ${status}`, () => {
        const its = stream.got
          .flatMap((message): AgentSession[] => {
            if (message.type === 'snapshot') return message.sessions;
            return message.type === 'changed' && message.topic === 'sessions'
              ? [message.entity]
              : [];
          })
          .at(-1);
        return its?.status === status && its;
      });
    const { id } = await sees('working');

    const bodies: string[] = [];
    const send = async (
      what: 'sessionWindow' | 'sessionFolder',
      credential: string,
      more = {}
    ) => {
      const { status, body } = await get(hub.port, ROUTES[what].path, {
        credential,
        body: { idempotencyKey: randomUUID(), session: id, ...more },
      });
      bodies.push(body);
      return { status, answer: JSON.parse(body) as SessionActed };
    };
    const here = credentialOf('here');

    // Who may not. Nothing gets to the helper.
    const mctl = await secretOf(box.state, 'credential');
    for (const what of ['sessionWindow', 'sessionFolder'] as const) {
      for (const [credential, status] of [
        [mctl, 403],
        [credentialOf('without control'), 403],
        [credentialOf('elsewhere'), 404],
      ] as const)
        expect((await send(what, credential)).status).toBe(status);
      for (const more of [
        { folder: path.join(box.home, MARK) },
        { command: MARK },
        { session: randomUUID() },
        { session: `../${MARK}` },
      ])
        expect((await send(what, here, more)).status).toBeGreaterThan(399);
    }
    expect(toHelper()).toEqual([]);

    // Each once, and the same key twice is once.
    const idempotencyKey = randomUUID();
    const first = await send('sessionFolder', here, { idempotencyKey });
    expect(first).toEqual({
      status: 200,
      answer: {
        hubId: first.answer.hubId,
        id,
        outcome: 'shown',
        program: 'file-manager',
      },
    });
    expect(await send('sessionFolder', here, { idempotencyKey })).toEqual(
      first
    );
    expect((await send('sessionWindow', here)).answer).toMatchObject({
      outcome: 'shown',
      program: 'console',
    });
    expect(toHelper()).toEqual([
      session.folder,
      { pid: session.pid, startTime: START },
    ]);

    // While a helper hangs, another one is not started, and the tiles go on.
    fs.writeFileSync(`${given}-hangs`, '');
    const hanging = send('sessionWindow', here);
    await until('the helper runs', () => toHelper().length === 3);
    expect((await send('sessionFolder', here)).answer.outcome).toBe('busy');
    session.says('idle');
    await until('the tile changes', () =>
      stream.got.some(
        (message) =>
          message.type === 'changed' &&
          message.topic === 'sessions' &&
          message.entity.status !== 'working'
      )
    );
    fs.rmSync(`${given}-hangs`);
    expect((await hanging).answer.outcome).toBe('shown');

    await session.kill();
    await sees('ended');
    for (const what of ['sessionWindow', 'sessionFolder'] as const)
      expect((await send(what, here)).answer.outcome).toBe('ended');
    expect(toHelper()).toHaveLength(3);

    // All that the hub has told and written since then.
    expect(bodies.join()).not.toContain(MARK);
    expect(JSON.stringify(stream.got)).not.toContain(MARK);
    const lines = box
      .logLines()
      .filter(({ event }) => String(event).startsWith('session-'));
    expect(
      lines.map(({ event, outcome, program, pid }) => [
        event,
        outcome,
        program,
        pid,
      ])
    ).toEqual([
      ['session-folder', 'shown', 'file-manager', session.pid],
      ['session-window', 'shown', 'console', session.pid],
      ['session-folder', 'busy', null, null],
      ['session-window', 'shown', 'console', session.pid],
      ['session-window', 'ended', null, null],
      ['session-folder', 'ended', null, null],
    ]);
    expect(JSON.stringify(lines)).not.toContain(id);
    expect((await box.mctl(['hub', 'stop'])).status).toBe(0);
    // The audit tells the two apart, and names what each was about without its value.
    const db = new DatabaseSync(box.inState('hub.db'));
    const audit = db
      .prepare("SELECT * FROM audit WHERE action LIKE 'session%' ORDER BY id")
      .all();
    db.close();
    expect(audit.slice(-2)).toMatchObject([
      { action: 'sessionWindow', subject: 'session' },
      { action: 'sessionFolder', subject: 'session' },
    ]);
    expect(JSON.stringify(audit)).not.toContain(id);
    expect(filesWith(box.state, MARK)).toEqual([]);
    // The same look finds what is there.
    expect(filesWith(box.home, MARK)).toContain('given');
  });
});
