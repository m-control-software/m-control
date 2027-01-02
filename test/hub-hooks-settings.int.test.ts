import { spawn } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { describe, expect, it, onTestFinished } from 'vitest';
import { newBox, newInstalledBox, runNode, useHubBuild } from './hub-sandbox';
import { MARK, follow, newClaude } from './made-up-claude';

/**
 * `mctl hub hooks install | remove | status` as processes, in an installed copy: what is written there runs, and nothing
 * that ends or disturbs them leaves a part of a file. The rest is in apps/mctl/test/hub-hooks-settings.test.ts.
 */

useHubBuild();

const WINDOWS = process.platform === 'win32';
const LIMIT = 120_000;
const BEFORE = JSON.stringify(
  { env: { TOKEN: MARK }, hooks: { Stop: [{ hooks: [{ command: MARK }] }] } },
  null,
  2
);

function installedBox() {
  const box = newInstalledBox(onTestFinished, ['2.0.0', '1.0.0']);
  const folder = path.join(box.home, '.claude');
  const file = path.join(folder, 'settings.json');
  fs.mkdirSync(folder);
  fs.writeFileSync(file, BEFORE);
  const hooks = (...args: string[]) => box.mctl(['hub', 'hooks', ...args]);
  const read = () => fs.readFileSync(file, 'utf-8');
  return { ...box, folder, file, hooks, read };
}
type InstalledBox = ReturnType<typeof installedBox>;

/** Runs the hook of an event as it stands in the file, and as Claude Code does: no shell, and the payload on its input. */
async function runWritten(
  { read, env, work }: InstalledBox,
  event: string,
  more: object = {}
) {
  const [{ hooks }] = JSON.parse(read()).hooks[event];
  const [{ command, args }] = hooks;
  expect(command).toBe('node');
  const payload = JSON.stringify({
    hook_event_name: event,
    session_id: `${MARK}-session`,
    ...more,
  });
  const child = spawn(command, args, { cwd: work, env, windowsHide: true });
  let said = '';
  for (const output of [child.stdout, child.stderr])
    output.on('data', (chunk) => (said += chunk));
  child.stdin.on('error', () => undefined);
  child.stdin.end(payload);
  const code = await new Promise((resolve, reject) =>
    child.on('error', reject).on('close', resolve)
  );
  expect([code, said]).toEqual([0, '']);
}

describe('the hooks that are written', { timeout: LIMIT }, () => {
  it('reach the tile of a session, and no output has a path', async () => {
    const box = installedBox();
    const said: string[] = [];
    const run = async (status: number, ...args: string[]) => {
      const result = await box.hooks(...args);
      said.push(result.stdout, result.stderr);
      expect(result.status, result.stdout + result.stderr).toBe(status);
      return result;
    };
    await run(0, 'status');
    // No hub runs yet, and none is asked.
    await run(0, 'install');
    expect(fs.existsSync(box.state)).toBe(false);

    const client = await follow(box.state, await box.started());
    const claude = await newClaude(box.folder);
    claude.says({ status: 'waiting', waitingFor: 'dialog open' });
    await client.sees({ status: 'idle', verified: false });
    await runWritten(box, 'Notification', {
      notification_type: 'agent_needs_input',
    });
    await client.sees({ status: 'awaiting-input', statusSource: 'hooks' });

    await run(0, 'status');
    await run(0, 'remove');
    expect(box.read()).toBe(BEFORE);
    await run(1, 'status', '--profile=nobody');
    fs.writeFileSync(box.file, `{"${MARK}": // ${MARK}`);
    for (const command of ['status', 'install', 'remove'])
      await run(1, command);
    fs.writeFileSync(box.inHome('config.json'), `{"${MARK}"`);
    for (const command of ['status', 'install', 'remove'])
      await run(1, command);
    for (const text of [path.basename(box.home), MARK])
      expect(said.join('\n')).not.toContain(text);
  });

  it('run on after a rollback, also to a version from before hooks', async () => {
    const box = installedBox();
    expect((await box.hooks('install')).status).toBe(0);
    const installed = box.read();
    fs.rmSync(box.inHome('app', '1.0.0', 'apps/hook'), { recursive: true });
    for (const version of ['1.0.0', '2.0.0']) {
      expect((await box.mctl(['rollback'])).status).toBe(0);
      expect(box.current()).toBe(version);
      await runWritten(box, 'PermissionRequest');
    }
    expect(box.read()).toBe(installed);
    expect((await box.hooks('install')).stdout).toContain('installed already');
  });

  it('are not written by a checkout while no m-control is installed', async () => {
    const box = newBox();
    fs.mkdirSync(path.join(box.home, '.claude'));
    const { status, stderr } = await box.mctl(['hub', 'hooks', 'install']);
    expect([status, stderr]).toEqual([
      1,
      expect.stringContaining('run the installed m-control'),
    ]);
    expect(fs.readdirSync(path.join(box.home, '.claude'))).toEqual([]);
  });
});

describe('the settings file', { timeout: LIMIT }, () => {
  it('is the one of before or the new one when mctl is killed at any moment', async () => {
    const box = installedBox();
    const began = performance.now();
    await box.hooks('install');
    const ms = performance.now() - began;
    const installed = box.read();
    let changes = 0;
    for (let n = 0; n < 24; n++) {
      const was = box.read();
      const command = was === BEFORE ? 'install' : 'remove';
      const child = spawn(
        process.execPath,
        [box.inHome('mctl.js'), 'hub', 'hooks', command],
        { cwd: box.work, env: box.env, stdio: 'ignore' }
      );
      const ended = new Promise((resolve) => child.on('exit', resolve));
      // The write is at the end.
      const at = ms * (0.5 + (n % 12) / 20);
      await new Promise((resolve) => setTimeout(resolve, at));
      child.kill('SIGKILL');
      await ended;
      expect([BEFORE, installed]).toContain(box.read());
      if (box.read() !== was) changes++;
    }
    console.log(`killed 24 times, and ${changes} times it was done by then`);
    await box.hooks('install');
    expect(box.read()).toBe(installed);
  });

  it('is whole when several change it at once', async () => {
    const box = installedBox();
    const results = await Promise.all(
      Array.from({ length: 5 }, () => box.hooks('install'))
    );
    for (const { status, stderr } of results)
      if (status !== 0) expect(stderr).toMatch(/Nothing was changed/);
    expect(results.some(({ status }) => status === 0)).toBe(true);
    const names = fs.readdirSync(box.folder);
    expect(names.filter((name) => name.endsWith('.tmp'))).toEqual([]);
    for (const name of names.filter((name) => name.endsWith('.bak')))
      expect([BEFORE, box.read()]).toContain(
        fs.readFileSync(path.join(box.folder, name), 'utf-8')
      );
    expect((await box.hooks('install')).stdout).toContain('installed already');
    await box.hooks('remove');
    expect(box.read()).toBe(BEFORE);
  });

  it.runIf(WINDOWS)(
    'waits for a program that has the file open, and not for ever',
    async () => {
      const box = installedBox();
      /** As a virus scanner does it: others may read, and nobody may replace it. */
      const hold = async (ms: number) => {
        const script = `$f = [IO.File]::Open($env:HELD, 'Open', 'Read', 'Read'); 'open'; Start-Sleep -Milliseconds ${ms}; $f.Close()`;
        const child = spawn(
          'powershell.exe',
          ['-NoProfile', '-NonInteractive', '-Command', script],
          { env: { ...box.env, HELD: box.file }, windowsHide: true }
        );
        onTestFinished(() => void child.kill());
        const ended = new Promise((resolve) => child.on('exit', resolve));
        await new Promise((resolve) => child.stdout.once('data', resolve));
        return { child, ended };
      };
      const long = await hold(60_000);
      const refused = await box.hooks('install');
      expect(refused.status).toBe(1);
      expect(refused.stderr).toMatch(/could not be replaced \(E\w+\)/);
      expect(box.read()).toBe(BEFORE);
      expect(fs.readdirSync(box.folder)).toEqual(['settings.json']);
      long.child.kill();
      await long.ended;

      const short = await hold(1_500);
      const done = await box.hooks('install');
      expect(done.status, done.stderr).toBe(0);
      await short.ended;
    }
  );
});
