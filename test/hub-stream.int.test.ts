import * as fs from 'fs';
import * as path from 'path';
import type { AgentSession } from '@m-control/contracts';
import { describe, expect, it, onTestFinished } from 'vitest';
import {
  frame,
  openStream,
  rawSocket,
  upgradeRequest,
} from '@m-control/test-support';
import {
  type Box,
  get,
  isHubAlive,
  newBox,
  signIn,
  useHubBuild,
} from './hub-sandbox';

/**
 * The event stream of a real hub, over a lost connection, a restart and a stop. Everything
 * that one hub in the process of the test can show is in apps/hub/test/stream.int.test.ts.
 */

useHubBuild();

const LIMIT = 120_000;
const TITLE = 'a title that is in no file';
const session: AgentSession = {
  hubId: '3f0c1c52-7a5e-4a50-9d3a-5b1f0a7c9e11',
  id: '9b2d7f34-0c1e-4f7a-8a55-1f2e3d4c5b6a',
  agent: 'claude',
  profile: null,
  surface: 'terminal',
  project: null,
  title: TITLE,
  branch: null,
  status: 'working',
  statusSince: null,
  statusSource: 'registry',
  verified: true,
  readAt: '2026-12-29T10:00:00.000Z',
  lastStatus: null,
  sensitivity: 'local-only',
};
const STATUSES = ['idle', 'awaiting-input', 'done'] as const;

async function put(port: number | null, body: AgentSession): Promise<void> {
  const answer = await get(port, '/api/test/session', { body });
  expect(answer.status).toBe(200);
}
const connect = (port: number | null) => {
  const stream = openStream(port);
  onTestFinished(() => stream.leave());
  return stream;
};
/** A client that answers nothing once it is connected, not even that the hub closes. */
async function deaf(port: number | null, credential: string) {
  const client = rawSocket(
    port,
    upgradeRequest('GET /api/stream HTTP/1.1', `Host: 127.0.0.1:${port}`),
    frame(JSON.stringify({ type: 'hello', credential, cursor: null }))
  );
  onTestFinished(() => void client.socket.destroy());
  // The last field of the snapshot.
  await client.until('"devices"');
  return client;
}
const filesOf = (box: Box) =>
  fs
    .readdirSync(box.state, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.join(entry.parentPath, entry.name));

describe('the stream of a hub', { timeout: LIMIT }, () => {
  it('goes on after a lost connection, and begins again after a restart', async () => {
    const box = newBox();
    const { port, pid } = await box.started();
    const credential = await signIn(box.state, port);
    await put(port, session);

    const lost = await deaf(port, credential);
    const [, cursor] = /"cursor":"([\w-]+)"/.exec(lost.received()) ?? [];
    const [, startedAt = ''] =
      /"startedAt":"([^"]+)"/.exec(lost.received()) ?? [];
    lost.socket.resetAndDestroy();
    for (const status of STATUSES) await put(port, { ...session, status });

    const back = connect(port);
    await back.hello(credential, cursor);
    const [start, ...changes] = await back.until(4);
    expect(start).toMatchObject({ type: 'start', resumed: true, startedAt });
    expect(changes).toEqual(
      STATUSES.map((status) => ({
        type: 'changed',
        topic: 'sessions',
        cursor: expect.any(String),
        entity: { ...session, status },
      }))
    );

    expect((await box.mctl(['hub', 'stop'])).status).toBe(0);
    expect((await back.closed).code).toBe(1001);
    expect(await isHubAlive(box.state, pid)).toBe(false);
    const next = await box.started();
    const again = connect(next.port);
    await again.hello(credential, back.cursor());
    const [first, snapshot] = await again.until(2);
    expect(first).toMatchObject({ type: 'start', resumed: false });
    // So whoever closed a notice of the first hub knows that this one is another.
    expect(first.type === 'start' && first.startedAt > startedAt).toBe(true);
    // What the hub has found out before is not true any more, and the devices are the same.
    expect(snapshot).toMatchObject({ type: 'snapshot', sessions: [] });
    expect(snapshot.type === 'snapshot' && snapshot.devices).toMatchObject([
      { client: 'cli' },
      { client: 'browser' },
    ]);
    expect(box.logLines().at(-1)).toMatchObject({
      event: 'stream-not-resumed',
      after: null,
    });

    const cursors = [...back.got, ...again.got].flatMap((message) =>
      'cursor' in message ? [message.cursor] : []
    );
    expect(cursors).toHaveLength(4);
    const files = filesOf(box);
    expect(files.length).toBeGreaterThan(2);
    for (const file of files) {
      const text = fs.readFileSync(file, 'utf-8');
      for (const word of [TITLE, session.id, credential, cursor, ...cursors])
        expect(text, file).not.toContain(word);
    }
  });

  it('ends with the hub, in time, also for a client that does not answer', async () => {
    const box = newBox();
    const { port, pid } = await box.started({ TRIAL_FAULT: 'patient' });
    const credential = await signIn(box.state, port);
    const two = [connect(port), connect(port)];
    for (const stream of two) await stream.hello(credential);
    for (const stream of two) await stream.until(2);
    // A browser that signs in shows up on both.
    await signIn(box.state, port);
    for (const stream of two)
      expect((await stream.until(3))[2]).toMatchObject({
        type: 'changed',
        topic: 'devices',
        entity: { client: 'browser', place: 'this-machine' },
      });
    const silent = await deaf(port, credential);

    const stop = await box.mctl(['hub', 'stop']);
    expect(stop).toMatchObject({ status: 0, stderr: '' });
    for (const stream of two)
      expect(await stream.closed).toEqual({ code: 1001, reason: '' });
    await silent.ended;
    expect(await isHubAlive(box.state, pid)).toBe(false);
    // The one that does not answer was cut off, and nobody waited for the time that a request gets.
    expect(box.logLines().at(-1)).toMatchObject({ event: 'stopped' });
  });
});
