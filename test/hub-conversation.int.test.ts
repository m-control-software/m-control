import { type ChildProcess, execFileSync, spawn } from 'child_process';
import { createHash, randomUUID } from 'crypto';
import { once } from 'events';
import * as fs from 'fs';
import * as path from 'path';
import {
  type AgentSession,
  ROUTES,
  type Scope,
  type SessionConversation,
} from '@m-control/contracts';
import type { HubStatus } from '@m-control/core';
import { openStream } from '@m-control/test-support';
import { describe, expect, it, onTestFinished } from 'vitest';
import {
  type Box,
  WINDOWS,
  get,
  newBox,
  secretOf,
  until,
  useHubBuild,
} from './hub-sandbox';

/**
 * Where the text of a conversation goes in a real hub: to a browser of this machine, and nowhere else. And
 * what a log that hangs costs. The log is made up, in a throwaway home.
 */

useHubBuild();

const LIMIT = 120_000;
/** In every text, every key and every other value of the log. */
const MARK = 'okapi';

/** Devices as a hub has saved them, each with a credential that this test knows. */
const DEVICES: Record<string, { place: string; scopes: Scope[] }> = {
  here: { place: 'this-machine', scopes: ['status', 'content'] },
  'without content': { place: 'this-machine', scopes: ['status'] },
  elsewhere: { place: 'elsewhere', scopes: ['status', 'content'] },
};
const credentialOf = (name: string) => `mctl_${name.replaceAll(' ', '-')}`;
function writeDevices(box: Box) {
  const createdAt = '2026-12-30T08:00:00.000Z';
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
        createdAt,
        ...entry,
      })),
    })
  );
}

/** A hub whose reads of a log fail or hang when a file says so. */
async function startHub(box: Box) {
  writeDevices(box);
  const flag = (name: string) => path.join(box.home, name);
  const pipe = flag('pipe');
  // A real one, so that a thread of Node really waits for it.
  if (!WINDOWS) execFileSync('mkfifo', [pipe]);
  const script = flag('faults.js');
  fs.writeFileSync(
    script,
    `const { existsSync } = require('fs');
    const fs = require('fs/promises');
    const { open } = fs;
    fs.open = async (file, ...more) => {
      if (!String(file).endsWith('.jsonl')) return open(file, ...more);
      if (existsSync(${JSON.stringify(flag('fails'))}))
        throw Object.assign(new Error('EACCES: ${MARK} ' + file), { code: 'EACCES', path: '${MARK}' });
      if (!existsSync(${JSON.stringify(flag('hangs'))})) return open(file, ...more);
      if (process.platform !== 'win32') return open(${JSON.stringify(pipe)}, ...more);
      while (existsSync(${JSON.stringify(flag('hangs'))}))
        await new Promise((resolve) => setTimeout(resolve, 20));
      return open(file, ...more);
    };`
  );
  const hub = await box.started({
    NODE_OPTIONS: `--require ${JSON.stringify(script)}`,
    // No PowerShell: whose process it is does not matter here.
    M_CONTROL_START_TIMES: 'off',
  });
  return {
    hub,
    set: (name: 'fails' | 'hangs') => fs.writeFileSync(flag(name), ''),
    unset: (name: 'fails' | 'hangs') => {
      fs.rmSync(flag(name));
      if (name === 'hangs' && !WINDOWS)
        // Somebody who writes: now the one who reads goes on.
        fs.closeSync(fs.openSync(pipe, 'r+'));
    },
  };
}

/** Claude Code with one session and its log, as far as a hub can see it. */
async function newClaude(box: Box) {
  const config = path.join(box.home, '.claude');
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
  fs.mkdirSync(path.join(config, 'sessions'), { recursive: true });
  fs.mkdirSync(path.join(config, 'projects', 'shop'), { recursive: true });
  const log = path.join(config, 'projects', 'shop', 'chat-0001.jsonl');
  const line = (type: string, content: unknown, more = {}) =>
    fs.appendFileSync(
      log,
      `${JSON.stringify({
        type,
        timestamp: new Date().toISOString(),
        cwd: path.join(config, MARK),
        credential: MARK,
        [MARK]: MARK,
        message: { role: type, content, [MARK]: MARK },
        ...more,
      })}\n`
    );
  return {
    kill,
    line,
    log,
    says: (status: object) =>
      fs.writeFileSync(
        path.join(config, 'sessions', `${child.pid}.json`),
        JSON.stringify({
          pid: child.pid,
          sessionId: 'chat-0001',
          cwd: path.join(config, 'shop'),
          entrypoint: 'cli',
          statusUpdatedAt: Date.now(),
          ...status,
        })
      ),
    /** A turn with a marked text in everything. */
    works: () => {
      line('user', MARK, { origin: { kind: 'human' } });
      line('assistant', [{ type: 'thinking', thinking: `${MARK} thinks` }]);
      line('assistant', [{ type: 'text', text: `${MARK} says` }]);
      const input = { command: `echo ${MARK}`, [MARK]: MARK };
      line('assistant', [
        { type: 'tool_use', id: 'call-1', name: 'Bash', input },
      ]);
      const result = { type: 'tool_result', tool_use_id: 'call-1' };
      line('user', [{ ...result, content: `${MARK} gives` }]);
      line('system', null, { content: MARK });
      fs.appendFileSync(log, `{"half of a line":"${MARK}\n`);
    },
  };
}

/** A device that follows the stream, and asks for conversations. */
async function connect({ port }: HubStatus, credential: string) {
  const stream = openStream(port);
  onTestFinished(() => stream.leave());
  await stream.hello(credential);
  const session = () =>
    stream.got
      .flatMap((message): AgentSession[] => {
        if (message.type === 'snapshot') return message.sessions;
        return message.type === 'changed' && message.topic === 'sessions'
          ? [message.entity]
          : [];
      })
      .at(-1);
  return {
    stream,
    sees: (status: AgentSession['status']) =>
      until(`the session is ${status}`, () => {
        const its = session();
        return its?.status === status && its;
      }),
    ask: (id: string, more = '') =>
      get(port, `${ROUTES.sessionConversation.path}?session=${id}${more}`, {
        credential,
      }),
  };
}
type Client = Awaited<ReturnType<typeof connect>>;
const partOf = async (client: Client, id: string, more = '') => {
  const { status, body } = await client.ask(id, more);
  expect(status, body).toBe(200);
  return JSON.parse(body) as SessionConversation;
};
/** What the log of the hub has about conversations. */
const toldBy = (box: Box) =>
  box
    .logLines()
    .filter(({ event }) => event === 'session-conversation-not-read')
    .map(({ source, is }) => `${source}: ${is}`);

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

describe('the text of a conversation', { timeout: LIMIT }, () => {
  it('gets to a browser of this machine, and nowhere else', async () => {
    const box = newBox();
    const { hub, set, unset } = await startHub(box);
    const claude = await newClaude(box);
    claude.works();
    claude.says({ status: 'busy' });

    const here = await connect(hub, credentialOf('here'));
    const { id } = await here.sees('working');
    const others = {
      'without content': await connect(hub, credentialOf('without content')),
      elsewhere: await connect(hub, credentialOf('elsewhere')),
      mctl: await connect(hub, await secretOf(box.state, 'credential')),
    };
    await others['without content'].sees('working');
    await others.mctl.sees('working');

    const askOthers = async () => {
      const answers = Object.entries(others).map(async ([name, client]) => {
        const { status, body } = await client.ask(id);
        expect(body, name).not.toContain(MARK);
        return [name, status];
      });
      expect(Object.fromEntries(await Promise.all(answers))).toEqual({
        'without content': 403,
        elsewhere: 404,
        mctl: 404,
      });
    };

    // It is in the answer, so this test can see it.
    const first = await partOf(here, id);
    expect(first).toMatchObject({
      id,
      readable: 'yes',
      reset: true,
      entries: [
        { kind: 'said', by: 'user', text: MARK },
        { kind: 'said', by: 'agent', text: `${MARK} says` },
        { kind: 'call', does: 'run', about: `echo ${MARK}` },
        { kind: 'result', of: 'call-1', outcome: 'ok' },
      ],
    });
    const text = JSON.stringify(first);
    for (const part of ['thinks', 'gives', 'half', 'credential'])
      expect(text).not.toContain(part);
    await askOthers();

    // What goes wrong, and where the text is in the error.
    set('fails');
    expect(await partOf(here, id)).toMatchObject({
      readable: 'not-now',
      entries: [],
    });
    expect(await partOf(here, id)).toMatchObject({ readable: 'not-now' });
    await askOthers();
    unset('fails');
    for (const more of [`&${MARK}=1`, `&before=${MARK}`, `&after=../${MARK}`]) {
      const { status, body } = await here.ask(id, more);
      expect(status, more).toBe(400);
      expect(body).not.toContain(MARK);
    }

    // The session goes on, and then it ends.
    claude.line('assistant', [{ type: 'text', text: `${MARK} is done` }]);
    const after = `&after=${first.newer}`;
    expect(await partOf(here, id, after)).toMatchObject({
      reset: false,
      entries: [{ text: `${MARK} is done` }],
    });
    await claude.kill();
    await here.sees('ended');
    const last = await partOf(here, id);
    expect(last.entries).toHaveLength(5);
    await askOthers();

    // All that the hub has told and written since then.
    for (const { stream } of [here, ...Object.values(others)])
      expect(JSON.stringify(stream.got)).not.toContain(MARK);
    expect(toldBy(box)).toEqual(['claude: not-opened']);
    expect(filesWith(box.state, MARK)).toEqual([]);
    expect((await box.mctl(['hub', 'stop'])).status).toBe(0);
    expect(filesWith(box.state, MARK)).toEqual([]);
    // The same look finds what is there.
    expect(filesWith(box.home, MARK)).toContain(
      path.relative(box.home, claude.log)
    );
  });
});

describe('a log that hangs', { timeout: LIMIT }, () => {
  it('costs its own view, and the tiles go on', async () => {
    const box = newBox();
    const { hub, set, unset } = await startHub(box);
    const claude = await newClaude(box);
    claude.works();
    claude.says({ status: 'busy' });
    const client = await connect(hub, credentialOf('here'));
    const { id } = await client.sees('working');

    set('hangs');
    const hanging = partOf(client, id);
    // While it hangs, the session of the same profile changes, and everybody hears of it.
    claude.says({ status: 'waiting', waitingFor: 'permission prompt' });
    await client.sees('awaiting-permission');
    expect(await hanging).toMatchObject({ readable: 'not-now' });
    // No other one is opened, or each would take a thread.
    for (let i = 0; i < 6; i++)
      expect(await partOf(client, id)).toMatchObject({ readable: 'not-now' });
    claude.says({ status: 'busy' });
    await client.sees('working');
    expect(toldBy(box)).toEqual(['claude: late', 'claude: busy']);

    unset('hangs');
    await until('it is read again', async () => {
      const { readable, entries } = await partOf(client, id);
      return readable === 'yes' && entries.length === 4;
    });
  });
});
