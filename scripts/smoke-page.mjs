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
//   4. The page follows the hub: smoke-page-stream.mjs.
//
// Isolation: as in smoke.mjs, a throwaway HOME, and a port that was free a moment ago. The hub keeps
// it over a new start.
//
// Exit codes: 0 fine, 1 a problem, 2 the check could not run.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { createServer as createPort } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { LIMIT, launchChrome } from './chrome.mjs';
import { checkStream } from './smoke-page-stream.mjs';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const mctlFile = join(repoRoot, 'apps', 'mctl', 'dist', 'bundle', 'index.js');
const pageFolder = join(repoRoot, 'apps', 'hub', 'dist', 'bundle', 'page');

function cannotRun(message) {
  console.error(`smoke-page: ${message}`);
  process.exit(2);
}
if (!existsSync(mctlFile) || !existsSync(pageFolder))
  cannotRun("there is no build. Run 'pnpm build' first.");

async function freePort() {
  const server = createPort();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  await new Promise((resolve) => server.close(resolve));
  return port;
}

const sandbox = mkdtempSync(join(tmpdir(), 'smoke page-'));
const env = {
  ...process.env,
  HOME: sandbox,
  USERPROFILE: sandbox,
  M_CONTROL_HUB_PORT: String(await freePort()),
};
delete env.M_CONTROL_STATE_DIR;

/** Runs a command of `mctl hub`, and gives what it printed. */
function hub(...args) {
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
  assert.equal(await tab.evaluate('location.href'), `${address}/`);
  // Before it is signed in too. The logo has a size only when it was loaded.
  assert.match(await tab.locator('main').innerText(), /v\d+\.\d+\.\d+-dev/);
  assert.ok(await tab.evaluate('document.images[0].naturalWidth > 0'));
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

const started = Date.now();
const debugPort = await freePort();
const browser = await launchChrome({ debugPort }).catch((err) =>
  cannotRun(err.message)
);
let exitCode = 0;
try {
  const [address] = /http:\/\/127\.0\.0\.1:\d+/.exec(hub('start'));
  const newContext = async () => {
    const context = await browser.newContext();
    await context.addInitScript(tellViolations);
    return context;
  };
  const openFile = () => pathToFileURL(hub('open', '--no-browser').trim()).href;

  const mine = await newContext();
  for (const visit of ['first', 'second']) {
    const { tab, reports } = await openTab(mine);
    await tab.goto(openFile());
    await expectPage(tab, address, 'Signed in since');
    assert.deepEqual(reports, [], `the ${visit} visit: the browser reports`);
    assert.equal(browsers(), 1, `devices after the ${visit} visit`);
  }
  const later = await openTab(mine);
  await later.tab.goto(address);
  await expectPage(later.tab, address, 'Signed in since');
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

  await checkStream({
    address,
    debugPort,
    hub,
    newContext,
    openTab,
    openFile,
    browsers,
    stateDir,
  });

  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  console.log(
    `smoke-page: the built page signs in with a code, follows its hub, and Chrome reports nothing. ${seconds} s.`
  );
} catch (err) {
  console.error(`smoke-page: FAILED. ${err.stack}`);
  exitCode = 1;
} finally {
  await browser.close();
  try {
    hub('stop');
  } finally {
    rmSync(sandbox, { recursive: true, force: true, maxRetries: 10 });
  }
}
process.exit(exitCode);
