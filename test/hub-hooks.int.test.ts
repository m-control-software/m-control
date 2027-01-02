import { spawn } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import {
  askHub,
  askHubForDevices,
  askHubForSecret,
  type HubStatus,
  hubStateDir,
  showDemo,
} from '@m-control/core';
import { describe, expect, it, onTestFinished } from 'vitest';
import { type Box, newBox, newInstalledBox, useHubBuild } from './hub-sandbox';
import { MARK, follow, newClaude } from './made-up-claude';

/**
 * From a hook of Claude Code to its tile, with the real program, a real hub and a made-up Claude Code. What an event
 * may do in every case: packages/agents/test/hook-facts.test.ts.
 */

useHubBuild();

const LIMIT = 120_000;
const configOf = (box: Box) => path.join(box.home, '.claude');

/** Runs the program of the checkout as Claude Code does. */
function hook(
  box: Box,
  event: string,
  more: object = {},
  env: NodeJS.ProcessEnv = {}
): Promise<void> {
  const payload = {
    session_id: `${MARK}-session`,
    cwd: `/work/${MARK}-shop`,
    hook_event_name: event,
    tool_input: { command: `${MARK} text` },
    ...more,
  };
  const program = path.join(box.rootOf('one'), 'apps/hook/report.js');
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [program, 'claude'], {
      cwd: box.work,
      env: { ...box.env, ...env },
      windowsHide: true,
    });
    let said = '';
    child.stdout.on('data', (chunk) => (said += chunk));
    child.stderr.on('data', (chunk) => (said += chunk));
    child.on('error', reject);
    child.on('close', (status) => {
      expect([status, said]).toEqual([0, '']);
      resolve();
    });
    child.stdin.end(JSON.stringify(payload));
  });
}
const notification = (box: Box, notification_type: string) =>
  hook(box, 'Notification', { notification_type, message: `${MARK} text` });

const secretOf = async (state: string): Promise<string> => {
  const answer = await askHubForSecret(state, 'hook');
  if (answer.outcome !== 'answered') throw new Error(answer.outcome);
  return answer.secret.hook;
};
const post = (port: number | null, credential: string, body: object) =>
  fetch(`http://127.0.0.1:${port}/api/hook-event`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${credential}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
  });
const event = (sessionId: string, name = 'PermissionRequest') => ({
  harness: 'claude',
  event: name,
  sessionId,
  kind: null,
});
/** Every file below a folder, as one text. */
const filesIn = (folder: string) =>
  fs
    .readdirSync(folder, { recursive: true, encoding: 'utf-8' })
    .map((name) => path.join(folder, name))
    .filter((file) => fs.statSync(file, { throwIfNoEntry: false })?.isFile())
    .map((file) => fs.readFileSync(file, 'latin1'))
    .join('\n');

describe('a hook of Claude Code', { timeout: LIMIT }, () => {
  it('names a wait and adds one, and leaves nothing of itself anywhere', async () => {
    const box = newBox();
    const hub = await box.started();
    const client = await follow(box.state, hub);
    const claude = await newClaude(configOf(box));

    claude.says({ status: 'busy' });
    await client.sees({ status: 'working', statusSource: 'registry' });
    // It also runs when nobody is asked, so it makes no wait.
    await hook(box, 'PermissionRequest');
    await notification(box, 'idle_prompt');
    await hook(box, 'NobodyKnowsThis');
    const { statusSource } = await client.sees({ status: 'working' });
    expect(statusSource).toBe('registry');
    await notification(box, 'agent_needs_input');
    await client.sees({
      status: 'awaiting-input',
      verified: false,
      statusSource: 'hooks',
    });
    // The main chat ends its turn while a helper of it waits.
    await hook(box, 'Stop');
    await hook(box, 'PermissionDenied');
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(client.all()[0]).toMatchObject({ status: 'awaiting-input' });
    // Only what the files say ends it.
    claude.says({ status: 'idle' });
    await client.sees({ status: 'idle', statusSource: 'registry' });

    claude.says({ status: 'waiting', waitingFor: 'dialog open' });
    await client.sees({ status: 'idle', verified: false });
    await hook(box, 'PermissionRequest');
    await client.sees({
      status: 'awaiting-permission',
      statusSource: 'hooks',
    });
    claude.says({ status: 'idle' });
    await client.sees({ status: 'idle', statusSource: 'registry' });
    // The notification about that dialog, which is closed by now.
    await notification(box, 'permission_prompt');
    await new Promise((resolve) => setTimeout(resolve, 1200));
    expect(client.all()[0]).toMatchObject({
      status: 'idle',
      statusSource: 'registry',
    });

    const credential = await secretOf(box.state);
    await box.mctl(['hub', 'stop']);
    const left = filesIn(box.state);
    expect(left).toContain('stopped');
    for (const text of [
      MARK,
      credential,
      'PermissionRequest',
      'agent_needs_input',
    ])
      expect(left).not.toContain(text);
  });

  it('is dropped for a session that nobody has, and for a hub that does not run', async () => {
    const box = newBox();
    await hook(box, 'PermissionRequest');
    expect(fs.existsSync(box.state)).toBe(false);
    const hub = await box.started();
    const client = await follow(box.state, hub);
    await notification(box, 'permission_prompt');
    expect(client.all()).toEqual([]);
  });

  it('comes a moment before its session is read, and counts all the same', async () => {
    const box = newBox();
    const client = await follow(box.state, await box.started());
    const claude = await newClaude(configOf(box));
    await notification(box, 'permission_prompt');
    claude.says({ status: 'busy', statusUpdatedAt: Date.now() - 60_000 });
    await client.sees({ status: 'awaiting-permission', verified: false });
  });

  it('is forgotten when the hub stops', async () => {
    const box = newBox();
    const client = await follow(box.state, await box.started());
    const claude = await newClaude(configOf(box));
    claude.says({ status: 'busy' });
    await client.sees({ status: 'working' });
    await notification(box, 'permission_prompt');
    await client.sees({ status: 'awaiting-permission' });
    await box.mctl(['hub', 'stop']);
    // On another port, which the program finds out by itself.
    const next = await follow(box.state, await box.started());
    await next.sees({ status: 'working' });
    await notification(box, 'permission_prompt');
    await next.sees({ status: 'awaiting-permission' });
  });
});

describe('the credential of the hooks', { timeout: LIMIT }, () => {
  it('is the same for all of them, good for an event alone, and ends with its hub', async () => {
    const box = newBox();
    const { port } = await box.started();
    const credential = await secretOf(box.state);
    expect(await secretOf(box.state)).toBe(credential);
    expect((await post(port, credential, event('a'))).status).toBe(200);
    const headers = { authorization: `Bearer ${credential}` };
    const other = await fetch(
      `http://127.0.0.1:${port}/api/session-conversation?session=${'0'.repeat(8)}`,
      { headers }
    );
    expect(other.status).toBe(403);
    for (const what of ['credential', 'code'] as const) {
      const mine = await askHubForSecret(box.state, what);
      if (mine.outcome !== 'answered') throw new Error(mine.outcome);
      const given = (mine.secret as Record<string, unknown>)[what] as string;
      const { status } = await post(port, given, event('a'));
      expect(status).toBe(what === 'credential' ? 403 : 401);
    }
    const list = await askHubForDevices(box.state);
    expect(list).toMatchObject({ devices: [{ client: 'cli' }] });

    await box.mctl(['hub', 'stop']);
    const next = await box.started();
    expect((await post(next.port, credential, event('a'))).status).toBe(401);
    expect(await secretOf(box.state)).not.toBe(credential);
  });

  it('is not there in a demo, whose sessions never change by an event', async () => {
    const box = newBox();
    await box.mctl(['hub', 'start', '--demo']);
    const answer = await askHub(box.demo, 'status');
    if (answer.outcome !== 'answered') throw new Error(answer.outcome);
    const hub: HubStatus = answer.status;
    expect(hub).not.toHaveProperty('hookTrials');
    expect(await askHubForSecret(box.demo, 'hook')).toEqual({
      outcome: 'refused',
      reason: 'UNKNOWN_COMMAND',
    });
    // Or it plays on, and changes by itself.
    const at = new Date().toISOString();
    const shown = { scene: 'one', frame: 0, at };
    expect(await showDemo(box.demo, shown)).toEqual({ outcome: 'shown' });
    const client = await follow(box.demo, hub);
    await client.sees({ agent: 'claude' });
    const before = client.got.length;
    await hook(box, 'PermissionRequest');
    // Also when somebody gives the hook the folder of a demo.
    const env = { M_CONTROL_STATE_DIR: box.demo };
    expect(hubStateDir('checkout', env)).toBe(box.demo);
    await hook(box, 'PermissionRequest', {}, env);
    expect((await post(hub.port, 'mctl_x', event('a'))).status).toBe(401);
    expect(client.got.slice(before)).toEqual([]);
  });
});

describe('mctl hub hooks try', { timeout: LIMIT }, () => {
  const TIMES =
    /took \d+ ms in the middle of 5 times, and \d+ ms at the slowest/;

  it('says that the event arrives with a hub, and how long it takes without one', async () => {
    const box = newBox();
    const none = await box.mctl(['hub', 'hooks', 'try']);
    expect(none).toMatchObject({ status: 1, stdout: '' });
    expect(none.stderr).toMatch(/^No hub runs/);
    expect(none.stderr).toMatch(TIMES);
    // It changes no file: not even the state folder is there.
    expect(fs.existsSync(box.state)).toBe(false);

    await box.started();
    const some = await box.mctl(['hub', 'hooks', 'try']);
    expect(some).toMatchObject({ status: 0, stderr: '' });
    expect(some.stdout).toMatch(/^OK The hub took the event, 5 times of 5\./);
    expect(some.stdout).toMatch(TIMES);
    expect((await box.status())?.hookTrials).toBe(5);
    expect(filesIn(box.state)).not.toContain('hook');
  });

  it('goes through the launcher in an installed copy', async () => {
    const box = newInstalledBox(onTestFinished, ['2.0.0', '1.0.0']);
    await box.started();
    const good = await box.mctl(['hub', 'hooks', 'try']);
    expect(good, good.stderr).toMatchObject({ status: 0, stderr: '' });
    // A launcher that starts nothing: the hub, which runs already, gets nothing.
    const launcher = box.inHome('app', 'launch.js');
    const script = fs.readFileSync(launcher, 'utf-8');
    const hook =
      "if (file === '--hook') launchHook(args[0] ?? '', args.slice(1));";
    expect(script).toContain(hook);
    fs.writeFileSync(launcher, script.replace(hook, "if (file === '--hook');"));
    const bad = await box.mctl(['hub', 'hooks', 'try']);
    expect(bad.status).toBe(1);
    expect(bad.stderr).toMatch(/took the event only 0 times of 5/);
  });
});

it(
  'ten thousand events for sessions that nobody has leave the hub as it was',
  async () => {
    const box = newBox();
    const hub = await box.started({ TRIAL_FAULT: 'fast' });
    const client = await follow(box.state, hub);
    const credential = await secretOf(box.state);
    let slowest = 0;
    let isOver = false;
    /** Another client, which asks again and again meanwhile. */
    const other = (async () => {
      while (!isOver) {
        const began = performance.now();
        const { status } = await fetch(
          `http://127.0.0.1:${hub.port}/api/health`
        );
        expect(status).toBe(200);
        slowest = Math.max(slowest, performance.now() - began);
      }
    })();
    for (let n = 0; n < 10_000; n += 50)
      await Promise.all(
        Array.from({ length: 50 }, async (_, i) => {
          const answer = await post(hub.port, credential, event(`id-${n + i}`));
          expect(answer.status).toBe(200);
        })
      );
    isOver = true;
    await other;
    expect(slowest).toBeLessThan(5000);
    expect(client.all()).toEqual([]);
    // It is still a hub: a session comes, and an event for it counts.
    const claude = await newClaude(configOf(box));
    claude.says({ status: 'busy' });
    await client.sees({ status: 'working' });
    await notification(box, 'permission_prompt');
    await client.sees({ status: 'awaiting-permission' });
    expect(filesIn(box.state)).not.toMatch(/id-\d+\b|PermissionRequest/);
  },
  LIMIT
);
