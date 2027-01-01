// The built page of the dashboard in the installed Chrome, from the built hub. `pnpm verify`
// runs it after the build. Only here is the page what a user gets: `ng serve` and the tests of
// the app have no content policy, so what that policy refuses is missing nowhere but here.
//
// It fails when the browser reports anything at all: an error or a warning on the console, a
// broken policy, a file that does not come. That the page has the contracts is shown by the sign-in:
// it reads the answer of the hub with them.
//
//   1. `mctl hub open --no-browser` writes the file, and Chrome opens it as a user's browser does.
//      The page is signed in, the address has no code, and the hub has one more device.
//   2. The same again: still one. Then without a code, and the page is still signed in.
//   3. A browser that was never signed in is not, and nobody sees the page in a frame.
//   4. What is in smoke-page-shell.mjs: the layouts, the brightness, the places and the app.
//   5. What is in smoke-page-settings.mjs: the sections of the settings, the look of a screen, and the keys.
//   6. What is in smoke-page-stream.mjs: the page follows a hub that ends, hangs and comes back.
//   7. What is in smoke-page-demo.mjs: the page of a demo hub, next to the real one, says that it is one.
//   8. What is in smoke-page-tiles.mjs: the tiles of the board, in every window.
//   9. What is in smoke-page-session.mjs: an open session, in every window, with a hostile text, and with its scrolling.
//  10. What is in smoke-page-limits.mjs: the limits that all screens share, in two browsers.
//  11. What is in smoke-page-devices.mjs: a browser that is removed is out at once, and another one sees it.
//
// --shots=<folder> writes a picture of each layout, for somebody to look at.
//
// Isolation: as in smoke.mjs, a throwaway HOME, and ports that were free a moment ago. Each hub keeps
// its own over a new start.
//
// Exit codes: 0 fine, 1 a problem, 2 the check could not run, 130 after Ctrl+C. Its hubs, its browsers and
// its folder are gone then too.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { createServer as createPort } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { LIMIT, launchChrome } from './chrome.mjs';
import { checkDemo } from './smoke-page-demo.mjs';
import { checkDevices } from './smoke-page-devices.mjs';
import { checkLimits } from './smoke-page-limits.mjs';
import { checkSession } from './smoke-page-session.mjs';
import { checkSettings } from './smoke-page-settings.mjs';
import { checkShell } from './smoke-page-shell.mjs';
import { checkStream } from './smoke-page-stream.mjs';
import { checkTiles } from './smoke-page-tiles.mjs';
import { Started } from './started.mjs';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const mctlFile = join(repoRoot, 'apps', 'mctl', 'dist', 'bundle', 'index.js');
const pageFolder = join(repoRoot, 'apps', 'hub', 'dist', 'bundle', 'page');

function cannotRun(message) {
  console.error(`smoke-page: ${message}`);
  process.exit(2);
}
const shots = process.argv[2]?.match(/^--shots=(.+)$/)?.[1];
if (process.argv.length > (shots ? 3 : 2))
  cannotRun('the one argument is --shots=<folder>.');
if (!existsSync(mctlFile) || !existsSync(pageFolder))
  cannotRun("there is no build. Run 'pnpm build' first.");

async function freePort() {
  const server = createPort();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  await new Promise((resolve) => server.close(resolve));
  return port;
}

const started = new Started();
/** Ctrl+C a second time ends this command too, and not the hub. */
function stopHub(...which) {
  try {
    hub('stop', ...which);
  } catch {
    hub('stop', ...which);
  }
}
const sandbox = started.add(
  () => mkdtempSync(join(tmpdir(), 'smoke page-')),
  (folder) => {
    try {
      stopHub('--demo');
      stopHub();
    } finally {
      rmSync(folder, { recursive: true, force: true, maxRetries: 10 });
    }
  }
);
const env = {
  ...process.env,
  HOME: sandbox,
  USERPROFILE: sandbox,
  M_CONTROL_HUB_PORT: String(await freePort()),
  M_CONTROL_DEMO_PORT: String(await freePort()),
};
delete env.M_CONTROL_STATE_DIR;
// Or its hub would show the real sessions of whoever runs this.
delete env.CLAUDE_CONFIG_DIR;
delete env.M_CONTROL_START_TIMES;

/** Runs a command of `mctl hub`, and gives what it printed. */
function hub(...args) {
  // Nothing starts again behind its end.
  if (args[0] !== 'stop') started.signal.throwIfAborted();
  const r = spawnSync(process.execPath, [mctlFile, 'hub', ...args], {
    cwd: sandbox,
    env,
    encoding: 'utf8',
    timeout: 40_000,
    killSignal: 'SIGKILL',
  });
  const what = `mctl hub ${args.join(' ')}`;
  assert.equal(r.status, 0, `${what}: ${r.stdout}${r.stderr}${r.error ?? ''}`);
  return r.stdout;
}

/** A tab, and all that the browser has to say about what is in it. */
async function openTab(context) {
  const tab = await context.newPage();
  tab.setDefaultTimeout(LIMIT);
  const reports = [];
  tab.on('console', (message) =>
    reports.push(`${message.type()}: ${message.text()}`)
  );
  tab.on('pageerror', (error) => reports.push(`thrown: ${error.message}`));
  tab.on('requestfailed', (request) =>
    reports.push(`${request.url()}: ${request.failure()?.errorText}`)
  );
  tab.on('response', (response) => {
    if (response.status() >= 400)
      reports.push(`${response.url()}: ${response.status()}`);
  });
  return { tab, reports };
}

/** Not every refusal of a policy is on the console, so the page says each one there. */
const tellViolations = () =>
  document.addEventListener('securitypolicyviolation', (event) =>
    console.error(
      `The policy refused ${event.violatedDirective}: ${event.blockedURI} ${event.sourceFile}:${event.lineNumber} ${event.sample}`
    )
  );

const stateDir = join(sandbox, '.m-control', 'state-dev');
/** The browsers that this hub knows. */
const browsers = () =>
  JSON.parse(readFileSync(join(stateDir, 'devices.json'))).devices.filter(
    ({ client }) => client === 'browser'
  ).length;

/** The page of the hub, once it says how things are. */
async function expectPage(tab, address, words) {
  await tab.waitForURL(`${address}/**`);
  const state = tab.getByRole('status');
  await state.getByText(words).waitFor();
  assert.equal(await tab.evaluate('location.href'), `${address}/#/`);
  // Before it is signed in too.
  assert.match(await tab.locator('mc-shell').innerText(), /v\d+\.\d+\.\d+-dev/);
  const logo = await tab.getByRole('img', { name: 'm-control' }).boundingBox();
  assert.ok(logo.width > 0 && logo.height > 0, 'the logo has a size');
}

/** A page of another origin that shows the dashboard in a frame. */
async function frameOf(address) {
  const server = createServer((_request, response) => {
    response.setHeader('content-type', 'text/html');
    response.end(`<iframe src="${address}/"></iframe>`);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    url: `http://127.0.0.1:${server.address().port}/`,
    close: () => server.close(),
  };
}

const began = Date.now();
const debugPort = await freePort();
let isRunning = false;
async function check() {
  const browser = await started.add(
    () => launchChrome({ debugPort, leavesSignals: true }),
    (one) => one.close()
  );
  isRunning = true;
  const [address] = /http:\/\/127\.0\.0\.1:\d+/.exec(hub('start'));
  const contextIn = async (one, options) => {
    const context = await one.newContext(options);
    await context.addInitScript(tellViolations);
    return context;
  };
  const newContext = (options) => contextIn(browser, options);
  const openFile = (...more) =>
    pathToFileURL(hub('open', '--no-browser', ...more).trim()).href;

  const mine = await newContext();
  for (const visit of ['first', 'second']) {
    const { tab, reports } = await openTab(mine);
    await tab.goto(openFile());
    await expectPage(tab, address, 'This browser is signed in.');
    assert.deepEqual(reports, [], `the ${visit} visit: the browser reports`);
    assert.equal(browsers(), 1, `devices after the ${visit} visit`);
  }
  const later = await openTab(mine);
  await later.tab.goto(address);
  await expectPage(later.tab, address, 'This browser is signed in.');
  assert.deepEqual(later.reports, [], 'a later visit: the browser reports');

  const other = await openTab(await newContext());
  await other.tab.goto(address);
  await expectPage(other.tab, address, 'Not signed in.');
  assert.deepEqual(other.reports, [], 'another browser: the browser reports');
  assert.equal(browsers(), 1, 'devices after a visit without a code');

  // Here the browser has to say something.
  const frame = await frameOf(address);
  const framed = await openTab(mine);
  await framed.tab.goto(frame.url);
  frame.close();
  assert.match(framed.reports.join(), /frame-ancestors/);
  assert.doesNotMatch(await framed.tab.frames()[1].content(), /mc-app/);

  await checkShell({ address, newContext, openTab, openFile, browsers, shots });
  await checkSettings({ address, hub, newContext, openTab, openFile, shots });
  await checkStream({
    address,
    debugPort,
    hub,
    newContext,
    openTab,
    openFile,
    browsers,
    stateDir,
    shots,
  });
  await checkDemo({
    address,
    hub,
    newContext,
    openTab,
    openFile,
    stateDir,
    shots,
  });
  // The demo still runs.
  const windowed = await started.add(
    () => launchChrome({ hasScrollBars: true, leavesSignals: true }),
    (one) => one.close()
  );
  const inWindowed = (options) => contextIn(windowed, options);
  await checkTiles({
    address,
    hub,
    newContext: inWindowed,
    openTab,
    openFile,
  });
  await checkSession({
    hub,
    stateDir,
    newContext: inWindowed,
    openTab,
    openFile,
  });
  await windowed.close();
  await checkLimits({ hub, newContext, openTab, openFile });
  await checkDevices({ hub, newContext, openTab, openFile });

  const seconds = ((Date.now() - began) / 1000).toFixed(1);
  console.log(
    `smoke-page: the built page signs in with a code, has every layout, can be installed, follows its hub, says when that one is a demo, shows every session in every window and opens it, is out when it is removed, and Chrome reports nothing. ${seconds} s.`
  );
}
try {
  await started.during(check);
} catch (err) {
  if (!isRunning) cannotRun(err.message);
  console.error(`smoke-page: FAILED. ${err.stack}`);
  process.exit(1);
}
process.exit(0);
