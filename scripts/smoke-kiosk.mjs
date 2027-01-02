// The window that covers one screen (apps/kiosk) on a real Windows, with the real WebView2 and the built hub. `pnpm verify` runs it
// after the build. Only here does anything touch the window: a finger, while somebody types in another window.
//
//   1. Without its screen, the script for a checkout says so, and nothing is shown or started.
//   2. Only a demo hub, and then none: the window shows its own page, also after that page was ended by force. The hub starts:
//      the dashboard comes, signed in.
//   3. Taps and a click of the mouse, while somebody types elsewhere: the page reacts, and every letter arrives there.
//      Left alone, neither the window nor its WebView2 keeps the processor busy.
//   4. The page asks for another address and another window, and gets neither.
//   5. When the window gets the keyboard all the same, its log says who had it, and it goes back.
//   6. The hub stops and starts: the dashboard comes back, as the same device.
//   7. The screen gets another size, and a finger scrolls there while somebody types.
//      The engine of WebView2 is ended by force: the window is whole again.
//   8. A second window is not started, a finger in the corner closes the first, and the log has no path, no user and no code.
//   9. The script for a checkout shows the window, and removes everything again.
//
// It types and clicks on the real screen, so it runs only in CI. With `--here` it runs on this computer: touch nothing then.
// It downloads the WebView2 SDK, 9 MB, by its hash (kiosk-sdk.ps1).
//
// Isolation: as in smoke.mjs, a throwaway HOME, and a throwaway LOCALAPPDATA.
// Exit codes: 0 fine or nothing to check here, 1 a problem, 2 the check could not run.

/* global addEventListener, devicePixelRatio, document, innerHeight, innerWidth, location */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import {
  closeSync,
  existsSync,
  mkdtempSync,
  openSync,
  readFileSync,
  rmSync,
} from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir, userInfo } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { setTimeout as pause } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { Started } from './started.mjs';

if (process.platform !== 'win32') {
  console.log('smoke-kiosk: the window is for Windows. Nothing to check.');
  process.exit(0);
}
if (process.env.CI !== 'true' && !process.argv.includes('--here')) {
  console.log(
    'smoke-kiosk: NOT RUN. It types and taps on the real screen, so CI runs it. To run it here, touch nothing and use: node scripts/smoke-kiosk.mjs --here'
  );
  process.exit(0);
}

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const mctlFile = join(repoRoot, 'apps', 'mctl', 'dist', 'bundle', 'index.js');
if (!existsSync(mctlFile)) {
  console.error("smoke-kiosk: there is no build. Run 'pnpm build' first.");
  process.exit(2);
}

/** Longer than anything takes. */
const LIMIT = 40_000;
/** How long the window is left alone, to see what it does at rest. */
const REST = 3_000;
/**
 * How much of the processor all of them together may use in that time, in milliseconds. At rest it is about 20 in CI. Something
 * that runs in a loop takes a whole processor, so most of REST.
 */
const MOST_AT_REST = 600;
/** The only screen of a runner. It is the primary one, so it has to be named. */
const SCREEN = '\\\\.\\DISPLAY1';

async function freePort() {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  await new Promise((resolve) => server.close(resolve));
  return port;
}

const started = new Started();
const sandbox = started.add(
  // With a letter that no code page of the West has, as a folder of a user can have.
  () => mkdtempSync(join(tmpdir(), 'smoke kiosk ł-')),
  async (folder) => {
    hub('stop');
    hub('stop', '--demo');
    for (let i = 0; i < 20 && existsSync(folder); i++) {
      try {
        rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
      } catch {
        // WebView2 ends a moment after the window.
        await pause(500);
      }
    }
  }
);
const debugPort = await freePort();
const env = {
  ...process.env,
  HOME: sandbox,
  USERPROFILE: sandbox,
  LOCALAPPDATA: sandbox,
  M_CONTROL_HUB_PORT: String(await freePort()),
  M_CONTROL_DEMO_PORT: String(await freePort()),
  // This script looks into the page through it. Only a window that is compiled with SMOKE reads it.
  SMOKE_BROWSER_ARGUMENTS: `--remote-debugging-port=${debugPort}`,
};
delete env.M_CONTROL_STATE_DIR;
delete env.CLAUDE_CONFIG_DIR;
// The modules of PowerShell 7 break 5.1, and it finds its own.
delete env.PSModulePath;

const folder = join(sandbox, 'm-control-window-checkout');
const program = join(folder, 'm-control-window.exe');
const logFile = join(folder, 'window.log');
const readLog = () =>
  existsSync(logFile) ? readFileSync(logFile, 'utf8') : '';

let step = Date.now();
function done(what) {
  console.log(`  ${((Date.now() - step) / 1000).toFixed(1)} s  ${what}`);
  step = Date.now();
}

/** Its output goes through a file: a hub that it starts would hold a pipe open. */
function run(command, args, wanted = 0) {
  const file = join(sandbox, 'output.txt');
  const to = openSync(file, 'w');
  const r = spawnSync(command, args, {
    cwd: sandbox,
    env,
    stdio: ['ignore', to, to],
    timeout: 120_000,
  });
  closeSync(to);
  const said = readFileSync(file, 'utf8');
  assert.equal(r.status, wanted, `${command} ${args.join(' ')}:\n${said}`);
  return said;
}
const hub = (...args) => run(process.execPath, [mctlFile, 'hub', ...args]);
const script = (name, args, wanted) =>
  run(
    'powershell',
    [
      ...['-NoProfile', '-ExecutionPolicy', 'RemoteSigned', '-File'],
      join(repoRoot, 'scripts', name),
      ...args,
    ],
    wanted
  );
const tryIt = (args, wanted) => script('kiosk-try.ps1', args, wanted);

/** Waits until something is true, and gives it. */
async function until(what, ask, limit = LIMIT) {
  const end = Date.now() + limit;
  for (;;) {
    const answer = await ask();
    if (answer) return answer;
    if (Date.now() > end)
      assert.fail(`not within ${limit / 1000} s: ${what}\n${readLog()}`);
    await pause(100);
  }
}
/** Waits for a line in the log, behind what was there at `from`. */
const logged = (what, from = 0) =>
  until(`the log says ${what}`, () => what.exec(readLog().slice(from)));

/** The hands of a user: see apps/kiosk/test/Hands.cs. */
function startHands() {
  const file = join(sandbox, 'hands.exe');
  const csc = `${process.env.WINDIR}\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe`;
  run(csc, [
    ...['/nologo', '/platform:x64', `/out:${file}`],
    join(repoRoot, 'apps', 'kiosk', 'test', 'Hands.cs'),
  ]);
  const hands = spawn(file, [], { stdio: ['pipe', 'pipe', 'inherit'] });
  const lines = createInterface({ input: hands.stdout })[
    Symbol.asyncIterator
  ]();
  return {
    async do(command) {
      hands.stdin.write(`${command}\n`);
      const { value = 'the hands have ended' } = await lines.next();
      assert.doesNotMatch(value, /^FAILED|ended$/, command);
      return value;
    },
    async end() {
      const ended = once(hands, 'exit');
      hands.stdin.end();
      await Promise.race([ended, pause(5000)]);
      hands.kill();
    },
  };
}

/** The page that the window shows, and the browser it is in. It is another one after the engine was ended. */
async function look() {
  const end = Date.now() + LIMIT;
  for (;;) {
    const browser = await chromium.connectOverCDP(
      `http://127.0.0.1:${debugPort}`
    );
    const page = browser.contexts()[0]?.pages()[0];
    if (page) {
      page.setDefaultTimeout(LIMIT);
      return { browser, page };
    }
    // One that was ended by force is in no list until there is another one in its place.
    await browser.close();
    if (Date.now() > end) assert.fail(`the window has no page\n${readLog()}`);
    await pause(200);
  }
}
/** Ends a process of WebView2 by force. */
async function endProcess(browser, kind) {
  const session = await browser.newBrowserCDPSession();
  const { processInfo } = await session.send('SystemInfo.getProcessInfo');
  process.kill(processInfo.find(({ type }) => type === kind).id);
}

/** What the window and each process of its WebView2 have used of the processor so far, in milliseconds. */
async function usedBy(window, browser, hands) {
  const session = await browser.newBrowserCDPSession();
  const { processInfo } = await session.send('SystemInfo.getProcessInfo');
  await session.detach();
  return new Map([
    [window.pid, Number(await hands.do(`cpu ${window.pid}`))],
    ...processInfo.map(({ id, cpuTime }) => [id, cpuTime * 1000]),
  ]);
}

const TYPED_IN = 'somebody types here';
/** Every letter has arrived, and the keyboard was nowhere else for a moment. */
function assertNoLoss(letters) {
  const [, sent, arrived, lost] = /^(\d+) (\d+)(.*)$/.exec(letters);
  assert.ok(Number(sent) >= 50, `only ${sent} letters were typed`);
  assert.equal(`${arrived}${lost}`, sent, `of ${sent} letters: ${letters}`);
  return sent;
}

async function check() {
  const sdk = join(folder, 'sdk');
  // CI keeps the package between its runs.
  const kept = process.env.WEBVIEW2_SDK_PACKAGE;
  if (kept) script('kiosk-sdk.ps1', ['-Folder', sdk, '-Yes', '-Package', kept]);
  const said = tryIt(['-Yes'], 1);
  assert.match(said, /No window: no screen was named/);
  assert.ok(!existsSync(logFile), 'a window was started without its screen');
  assert.match(run(process.execPath, [mctlFile, 'hub', 'status'], 1), /No hub/);
  const compiler = join(repoRoot, 'scripts', 'launcher', 'window.js');
  run(process.execPath, [compiler, folder, sdk, 'SMOKE']);
  done('compiled. Without its screen nothing is shown, and no hub is started');

  // A demo alone is no reason to show it.
  hub('start', '--demo');
  const hands = await started.add(startHands, (one) => one.end());
  assert.equal(await hands.do('click'), TYPED_IN);
  await hands.do('type');
  const options = [
    `--node=${process.execPath}`,
    `--mctl=${mctlFile}`,
    `--screen=${SCREEN}`,
  ];
  const startWindow = () =>
    spawn(program, options, { cwd: sandbox, env, stdio: 'ignore' });
  const window = started.add(startWindow, () => {
    // The last step has removed it.
    if (existsSync(program)) run(program, ['--stop']);
  });
  await logged(/own page, because there is no dashboard: No hub runs/);
  hub('stop', '--demo');
  let { browser, page } = await look();
  const ownPage = () => page.getByText('The hub does not answer.').waitFor();
  await ownPage();
  done('a demo hub alone: the window shows its own page');

  // What draws the page ends, and the next one has to get the page anew, also while there is no hub.
  await endProcess(browser, 'renderer');
  await logged(/a process of WebView2 ended: RenderProcessExited/);
  await browser.close().catch(() => undefined);
  ({ browser, page } = await look());
  await ownPage();
  await browser.close().catch(() => undefined);
  done('the page was ended by force without a hub, and is there again');

  hub('start');
  await logged(/the dashboard is shown/);
  const [, device] = await logged(/signed in as the device ([0-9a-f]{8})/);
  const first = assertNoLoss(await hands.do('letters'));
  done(`own page, then the dashboard. ${first} letters arrived meanwhile`);

  ({ browser, page } = await look());
  /** The middle of something in the page, in pixels of the screen. */
  async function at(what) {
    const box = await what.boundingBox();
    const ratio = await page.evaluate(() => devicePixelRatio);
    return [box.x + box.width / 2, box.y + box.height / 2]
      .map((n) => Math.round(n * ratio))
      .join(' ');
  }
  const link = (name) => page.getByRole('link', { name, exact: true });
  await hands.do('type');
  await hands.do(`mouse ${await at(link('Settings'))}`);
  await until('a click opens the settings', () => /settings/.test(page.url()));
  for (const name of ['Appearance', 'About', 'Keyboard', 'Alerts']) {
    const before = page.url();
    await hands.do(`tap ${await at(link(name))}`);
    await until(`a tap opens ${name}`, () => page.url() !== before);
  }
  const taps = assertNoLoss(await hands.do('letters'));
  assert.equal(await hands.do('foreground'), TYPED_IN);
  assert.doesNotMatch(readLog(), /HAS THE KEYBOARD/);
  done(
    `a click and 4 taps opened what they hit, and ${taps} of ${taps} letters arrived`
  );

  const before = await usedBy(window, browser, hands);
  await pause(REST);
  const after = await usedBy(window, browser, hands);
  const [own, ...others] = [...after].map(([id, ms]) =>
    Math.round(ms - (before.get(id) ?? 0))
  );
  const rest = `at rest the window used the processor for ${own} ms in ${REST / 1000} s, and its WebView2 for ${others.join(' + ')} ms`;
  assert.ok(others.length > 0, 'the processes of WebView2 were not found');
  const all = others.reduce((sum, ms) => sum + ms, own);
  assert.ok(all < MOST_AT_REST, rest);
  done(rest);
  for (const [kind, loop] of Object.entries({
    frames:
      'globalThis.exp = true; (function f() { if (globalThis.exp) requestAnimationFrame(f) })()',
    busy: 'globalThis.exp = true; (function f() { const e = performance.now() + 40; while (performance.now() < e); if (globalThis.exp) setTimeout(f, 5) })()',
  })) {
    await page.evaluate(loop);
    const a = await usedBy(window, browser, hands);
    await pause(REST);
    const b = await usedBy(window, browser, hands);
    await page.evaluate('globalThis.exp = false');
    console.log(
      `    EXP ${kind}: ${[...b].map(([id, ms]) => Math.round(ms - (a.get(id) ?? 0))).join(' + ')} ms`
    );
  }

  const address = page.url();
  await page.evaluate(() => {
    window.open('https://example.com/');
    location.href = 'https://example.com/';
  });
  await logged(/asked for another window, and gets none/);
  await logged(/asked for another address, and stays/);
  assert.equal(page.url(), address);
  done('no other window and no other address');

  assert.match(await hands.do('give m-control window'), /^given/);
  await logged(/THIS WINDOW HAS THE KEYBOARD \(time 1\)\. Before it: hands/);
  await logged(/given back: True/);
  await logged(/the keyboard went to hands after \d+ ms/);
  assert.equal(await hands.do('foreground'), TYPED_IN);
  done('given the keyboard on purpose, it gives it back and says so');

  await hands.do('type');
  let from = readLog().length;
  hub('stop');
  await logged(/the hub does not answer, and the dashboard says so/, from);
  await page.getByText('The hub does not answer.', { exact: true }).waitFor();
  hub('start');
  await logged(/the hub answers again/, from);
  await logged(new RegExp(`signed in as the device ${device}`), from);
  const again = assertNoLoss(await hands.do('letters'));
  done(
    `the hub stopped and came back, as the same device. ${again} letters arrived`
  );

  const [was, , ...sizes] = (await hands.do('screen')).split(' ');
  // A small one: the settings have to scroll there.
  const other = sizes.find((size) => size === '640x480');
  assert.ok(other && other !== was, `this screen has only ${was} ${sizes}`);
  from = readLog().length;
  assert.equal(await hands.do(`screen ${other.replace('x', ' ')}`), 'result 0');
  await logged(new RegExp(`the window is ${other} at 0,0`), from);
  await until(
    'the page has the new size',
    async () =>
      (await page.evaluate(
        () =>
          `${innerWidth * devicePixelRatio}x${innerHeight * devicePixelRatio}`
      )) === other
  );
  done(`the screen went from ${was} to ${other}, and the window with it`);

  await page.evaluate(() => {
    location.hash = '#/settings/appearance';
    document.addEventListener(
      'scroll',
      ({ target }) => (document.title = `at ${Math.round(target.scrollTop)}`),
      { capture: true }
    );
  });
  await page.locator('mc-appearance-page').waitFor();
  const [x, y] = (await at(page.locator('mc-appearance-page'))).split(' ');
  await hands.do('type');
  await hands.do(`drag ${x} ${Math.min(Number(y), 440)} -200`);
  await until('a finger scrolls', async () =>
    /^at [1-9]/.test(await page.title())
  );
  const scrolled = assertNoLoss(await hands.do('letters'));
  from = readLog().length;
  await hands.do(`screen ${was.replace('x', ' ')}`);
  await logged(new RegExp(`the window is ${was} at 0,0`), from);
  done(`a finger scrolled, and ${scrolled} of ${scrolled} letters arrived`);

  from = readLog().length;
  await endProcess(browser, 'browser');
  await logged(/a process of WebView2 ended: BrowserProcessExited/, from);
  await logged(new RegExp(`signed in as the device ${device}`), from);
  await browser.close().catch(() => undefined);
  ({ browser, page } = await look());
  await link('Settings').waitFor();
  done('the engine was ended by force, and the dashboard is back');

  assert.equal(
    spawnSync(program, options, { cwd: sandbox, env, timeout: LIMIT }).status,
    0
  );
  await logged(/not started: it runs already/);
  assert.equal(
    hub('devices')
      .split('\n')
      .filter((line) => / browser /.test(line)).length,
    1
  );
  const ended = new Promise((resolve) => window.once('exit', resolve));
  // Closed by hand, on its own screen: a finger stays in the corner, and then says so.
  const [width] = was.split('x').map(Number);
  await hands.do('type');
  await page.evaluate(() => {
    globalThis.fingers = [];
    for (const type of 'pointerdown pointerup pointercancel contextmenu'.split(
      ' '
    ))
      addEventListener(
        type,
        (e) =>
          globalThis.fingers.push(
            `${type} ${e.pointerType} ${e.pointerId} at ${e.clientX},${e.clientY} ${Math.round(e.timeStamp)}`
          ),
        true
      );
  });
  const ask = async () => {
    from = readLog().length;
    await hands.do(`hold ${width - 30} 30 1900`);
    const seen = await page.evaluate(() => globalThis.fingers.splice(0));
    console.log(`    what the page saw of the finger: ${seen.join('; ')}`);
    await logged(/somebody holds the corner/, from);
  };
  await ask();
  await hands.do(`tap ${width - 30} 30`);
  await logged(/the window stays/, from);
  await ask();
  assert.equal(window.exitCode, null, 'the window was closed by "Keep it"');
  await browser.close();
  await hands.do(`tap ${Math.round(width * 0.625)} 30`);
  await logged(/closed on its screen/);
  assertNoLoss(await hands.do('letters'));
  assert.equal(await ended, 0);
  done('a finger that stays in the corner closes the window');
  const log = readLog();
  assert.match(log, /the window ended\. It had the keyboard 1 time\(s\)/);
  assert.doesNotMatch(log, /FAILED|a fault|NOT SIGNED IN|#code=(?!<)/);
  assert.doesNotMatch(log, /[a-z]:\\/i);
  assert.ok(!log.includes(userInfo().username), 'the log names the user');
  console.log(log.trim().replace(/^/gm, '    ').replaceAll('\r', ''));
  hub('stop');
  done('one window, one device, and nothing private in the log above');

  const shown = tryIt(['-Yes', '-Screen', SCREEN]);
  assert.match(shown, /OK The dashboard is shown, and it is signed in/);
  const removed = tryIt(['-Remove']);
  assert.match(removed, /OK Everything of the window is removed/);
  assert.doesNotMatch(removed, /Remove it later/);
  assert.ok(!existsSync(folder), 'the folder of the window is still there');
  run(process.execPath, [mctlFile, 'hub', 'status'], 1);
  done('the script for a checkout shows the window, and removes everything');
}

try {
  await started.during(check);
  console.log('smoke-kiosk: OK');
  process.exit(0);
} catch (err) {
  console.error(`smoke-kiosk: ${err.stack ?? err}\n${readLog()}`);
  process.exit(1);
}
