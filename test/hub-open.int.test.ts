import { spawn } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { describe, expect, it, onTestFinished } from 'vitest';
import {
  type Box,
  WINDOWS,
  get,
  hang,
  isAlive,
  newBox,
  until,
  useHubBuild,
} from './hub-sandbox';

/**
 * `mctl hub open` with real hubs. No test opens a browser: on Linux an `xdg-open` of the test
 * stands in for the program of the system, and on Windows the command has a unit test, in
 * apps/mctl/test/hub-open.test.ts. scripts/smoke-page.mjs opens the file in a real browser.
 */

useHubBuild();

const LIMIT = 120_000;

/** What the file leads to, and the code in it. */
function readFile(file: string) {
  const text = fs.readFileSync(file, 'utf-8');
  const [, address, code] =
    /content="0;url=(http:\/\/[^"#]+)#code=([\w-]+)"/.exec(text) ?? [];
  return { address, code };
}
const trade = (port: number | null, code: string) =>
  get(port, '/api/sign-in', { body: { code } });

const fileIn = (box: Box) => box.inState('open.html');
const isThere = (box: Box) => fs.existsSync(fileIn(box));

describe('mctl hub open --no-browser', { timeout: LIMIT }, () => {
  it('prints the path of a file that signs one browser in', async () => {
    const box = newBox();
    const { port } = await box.started();
    const result = await box.mctl(['hub', 'open', '--no-browser']);
    expect(result).toMatchObject({
      status: 0,
      stdout: `${fileIn(box)}\n`,
      stderr: '',
    });
    if (!WINDOWS) {
      expect(fs.statSync(fileIn(box)).mode & 0o777).toBe(0o600);
    }
    // The port was chosen by the system, so it can only come from the hub.
    const { address, code } = readFile(fileIn(box));
    expect(address).toBe(`http://127.0.0.1:${port}/`);
    expect((await get(port, '/')).body).toContain('1.2.3-dev');
    expect((await trade(port, code)).status).toBe(200);
    expect((await trade(port, code)).status).toBe(401);
    expect(JSON.stringify(box.logLines())).not.toContain(code);
  });

  it('writes over the file of the time before', async () => {
    const box = newBox();
    const { port } = await box.started();
    await box.mctl(['hub', 'open', '--no-browser']);
    const first = readFile(fileIn(box)).code;
    await box.mctl(['hub', 'open', '--no-browser']);
    const second = readFile(fileIn(box)).code;
    expect(second).not.toBe(first);
    expect((await trade(port, second)).status).toBe(200);
    const files = fs.readdirSync(box.state).filter((f) => /html/.test(f));
    expect(files).toEqual(['open.html']);
  });

  it('leaves a file that the next start or stop takes away', async () => {
    const box = newBox();
    await box.started();
    await box.mctl(['hub', 'open', '--no-browser']);
    await box.mctl(['hub', 'stop']);
    expect(isThere(box)).toBe(false);
    fs.writeFileSync(fileIn(box), 'left by a hub that was killed');
    await box.started();
    expect(isThere(box)).toBe(false);
  });

  it('leaves a file that a start takes away also when the hub hangs', async () => {
    const box = newBox();
    await box.started();
    await box.mctl(['hub', 'open', '--no-browser']);
    expect(readFile(fileIn(box)).code).toBeDefined();
    await hang(box);
    const { status, stderr } = await box.mctl(['hub', 'start']);
    expect(status).toBe(1);
    expect(stderr).toContain('A hub runs, but it does not answer');
    expect(isThere(box)).toBe(false);
  });

  // Windows has no signals.
  it.skipIf(WINDOWS)(
    'leaves a file that a start takes away also when it is cancelled',
    async () => {
      const box = newBox();
      await box.started();
      await box.mctl(['hub', 'open', '--no-browser']);
      await hang(box);
      const mctl = path.join(box.rootOf('one'), 'apps/mctl/dist/index.js');
      const child = spawn(process.execPath, [mctl, 'hub', 'start'], {
        env: box.env,
        stdio: ['ignore', 'ignore', 'pipe'],
      });
      onTestFinished(() => void child.kill('SIGKILL'));
      let stderr = '';
      child.stderr.on('data', (chunk) => (stderr += chunk));
      const ended = new Promise((resolve) => child.once('close', resolve));
      // Now it asks, and it gives the hub 3 seconds.
      await new Promise((resolve) => setTimeout(resolve, 1000));
      child.kill('SIGINT');
      expect(await ended).toBe(1);
      expect(stderr).toContain('Cancelled');
      expect(isThere(box)).toBe(false);
    }
  );

  it('leads to a dev server when it is told to, with a code of the hub', async () => {
    const box = newBox();
    const { port } = await box.started();
    const at = '--at=http://127.0.0.1:4200';
    const { status } = await box.mctl(['hub', 'open', at, '--no-browser']);
    expect(status).toBe(0);
    const { address, code } = readFile(fileIn(box));
    expect(address).toBe('http://127.0.0.1:4200/');
    expect((await trade(port, code)).status).toBe(200);
  });

  it('says that no hub runs, and how to start one', async () => {
    const box = newBox();
    const result = await box.mctl(['hub', 'open']);
    expect(result).toMatchObject({ status: 1, stdout: '' });
    expect(result.stderr).toContain('No hub runs');
    expect(result.stderr).toContain('mctl hub start');
    expect(fs.existsSync(box.state)).toBe(false);
  });
});

describe.skipIf(WINDOWS)('mctl hub open', { timeout: LIMIT }, () => {
  /** An `xdg-open` that is first in PATH and notes what it was started with. */
  function programs(box: Box, script?: string) {
    const bin = path.join(box.work, 'bin');
    const seen = path.join(box.work, 'seen');
    fs.mkdirSync(bin);
    if (script !== undefined)
      fs.writeFileSync(
        path.join(bin, 'xdg-open'),
        `#!/bin/sh\necho "$$ $# $*" > "${seen}.new" && mv "${seen}.new" "${seen}"\n${script}\n`,
        { mode: 0o755 }
      );
    return {
      // Nothing else is in it when there is no script.
      extra: { PATH: script === undefined ? bin : `${bin}:/usr/bin:/bin` },
      seen: () => fs.readFileSync(seen, 'utf-8').trim(),
    };
  }

  it('hands over the path, and the code to nobody', async () => {
    const box = newBox();
    await box.started();
    const { extra, seen } = programs(box, 'exit 0');
    const { status, stdout, stderr } = await box.mctl(['hub', 'open'], {
      extra,
    });
    expect({ status, stderr }).toEqual({ status: 0, stderr: '' });
    const { code } = readFile(fileIn(box));
    expect(seen()).toMatch(new RegExp(`^\\d+ 1 ${fileIn(box)}$`));
    expect(stdout).toContain('opens in your browser');
    expect(stdout).toContain(fileIn(box));
    expect(stdout).not.toContain(code);
  });

  it('does not wait for a program that stays as long as the browser', async () => {
    const box = newBox();
    await box.started();
    const { extra, seen } = programs(box, 'exec sleep 60');
    const { status, ms } = await box.mctl(['hub', 'open'], { extra });
    expect(status).toBe(0);
    expect(ms).toBeLessThan(20_000);
    const pid = Number(seen().split(' ')[0]);
    expect(isAlive(pid)).toBe(true);
    process.kill(pid, 'SIGKILL');
    await until('it has ended', () => !isAlive(pid));
  });

  it.each([
    ['is not there', undefined, 'there is no xdg-open'],
    ['fails', 'exit 3', 'xdg-open ended with 3'],
  ])('names the file when the program %s', async (_what, script, why) => {
    const box = newBox();
    await box.started();
    const { extra } = programs(box, script);
    const result = await box.mctl(['hub', 'open'], { extra });
    expect(result).toMatchObject({ status: 1, stdout: '' });
    expect(result.stderr).toContain(why);
    expect(result.stderr).toContain('within a minute');
    expect(result.stderr).toContain(fileIn(box));
    expect(result.stderr).not.toContain(readFile(fileIn(box)).code);
  });
});
