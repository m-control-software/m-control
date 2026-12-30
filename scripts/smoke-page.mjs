// The built page of the dashboard in the installed Chrome, from the built hub. `pnpm verify`
// runs it after the build. Only here is the page what a user gets: `ng serve` and the tests of
// the app have no content policy, so what that policy refuses is missing nowhere but here.
//
// It fails when the browser reports anything at all: an error or a warning on the console, a
// broken policy, a file that does not come.
//
// Isolation: as in smoke.mjs, a throwaway HOME, and a port that the system chooses.
//
// Exit codes: 0 fine, 1 a problem, 2 the check could not run.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LIMIT, launchChrome } from './chrome.mjs';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const mctlFile = join(repoRoot, 'apps', 'mctl', 'dist', 'bundle', 'index.js');
const pageFolder = join(repoRoot, 'apps', 'hub', 'dist', 'bundle', 'page');

function cannotRun(message) {
  console.error(`smoke-page: ${message}`);
  process.exit(2);
}
if (!existsSync(mctlFile) || !existsSync(pageFolder))
  cannotRun("there is no build. Run 'pnpm build' first.");

const sandbox = mkdtempSync(join(tmpdir(), 'smoke page-'));
const env = {
  ...process.env,
  HOME: sandbox,
  USERPROFILE: sandbox,
  M_CONTROL_HUB_PORT: '0',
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

const started = Date.now();
const browser = await launchChrome().catch((err) => cannotRun(err.message));
let exitCode = 0;
try {
  const [address] = /http:\/\/127\.0\.0\.1:\d+/.exec(hub('start'));
  const context = await browser.newContext();
  await context.addInitScript(tellViolations);
  const { tab, reports } = await openTab(context);
  await tab.goto(address);
  await tab.getByText('m-control').first().waitFor();
  assert.deepEqual(reports, [], 'the browser reports something');
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  console.log(`smoke-page: all checks passed in ${seconds} s.`);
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
