// End-to-end smoke test of the built bundles of mctl and the hub. CI and `pnpm verify` both run
// this file, so what passes locally is what CI checks.
//
// Isolation: HOME/USERPROFILE point at a throwaway directory and mctl runs from
// a throwaway cwd, so the smoke test can never read or overwrite the real
// ~/.m-control/config.json or a project config. M_CONTROL_TOOLS_ROOT is unset,
// so discovery falls back to this checkout's tools/.
//
// Sequence:
//   1. --help, init, list
//   2. doctor must FAIL on the fresh config (a tool declares requiredConfig
//      that nothing has set yet) — proves the required-config check works
//   3. merge every tool's test/smoke-config.json into the config
//   4. doctor must PASS
//   5. run the protocol reference tools
//   6. a run that fails must say so in its exit code
//   7. the hub: start, ask and stop it, from a folder without node_modules
//
// A tool with requiredConfig must ship test/smoke-config.json that supplies
// every required key (test/conformance.int.test.ts enforces it). The file holds a
// partial `tools` section; the string `${toolDir}` is replaced by the tool's
// absolute directory, so values can point at the tool's own examples.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const bundle = join(repoRoot, 'apps', 'mctl', 'dist', 'bundle', 'index.js');

/** Tools that `mctl run` must execute end to end. Pure, side-effect free. */
const SMOKE_RUN = [
  ['hello-world', 'name=CI'],
  ['hello-python', 'name=CI'],
];

if (!existsSync(bundle)) {
  console.error(`smoke: ${bundle} not found. Run 'pnpm build' first.`);
  process.exit(2);
}

const sandbox = mkdtempSync(join(tmpdir(), 'mctl-smoke-'));
const home = join(sandbox, 'home');
const cwd = join(sandbox, 'work');
for (const dir of [home, cwd]) mkdirSync(dir, { recursive: true });
const env = { ...process.env, HOME: home, USERPROFILE: home };
delete env.M_CONTROL_TOOLS_ROOT;
const configPath = join(home, '.m-control', 'config.json');

/** `expectFail`: true for any non-zero exit, or the exact code expected. */
function mctl(args, { expectFail = false } = {}) {
  console.log(`\n$ mctl ${args.join(' ')}`);
  const r = spawnSync(process.execPath, [bundle, ...args], {
    cwd,
    env,
    stdio: 'inherit',
  });
  const got = r.status ?? r.signal;
  const ok =
    typeof expectFail === 'number'
      ? got === expectFail
      : (got !== 0) === expectFail;
  if (!ok) {
    const want =
      expectFail === true ? 'a non-zero exit' : `exit ${+expectFail}`;
    throw new Error(`mctl ${args.join(' ')}: expected ${want}, got ${got}`);
  }
}

/** Every tools/<category>/<id>/ directory that holds a manifest.json. */
function toolDirs() {
  const root = join(repoRoot, 'tools');
  const dirs = [];
  for (const category of readdirSync(root, { withFileTypes: true })) {
    if (!category.isDirectory()) continue;
    for (const tool of readdirSync(join(root, category.name), {
      withFileTypes: true,
    })) {
      const dir = join(root, category.name, tool.name);
      if (tool.isDirectory() && existsSync(join(dir, 'manifest.json')))
        dirs.push(dir);
    }
  }
  return dirs;
}

function deepMerge(target, source) {
  for (const [key, value] of Object.entries(source)) {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      target[key] = deepMerge(target[key] ?? {}, value);
    } else {
      target[key] = value;
    }
  }
  return target;
}

function applySmokeConfig() {
  const config = JSON.parse(readFileSync(configPath, 'utf-8'));
  config.tools ??= {};
  for (const dir of toolDirs()) {
    const file = join(dir, 'test', 'smoke-config.json');
    if (!existsSync(file)) continue;
    // JSON.stringify escapes backslashes in Windows paths.
    const toolDir = JSON.stringify(dir).slice(1, -1);
    const raw = readFileSync(file, 'utf-8').replaceAll('${toolDir}', toolDir);
    const { tools } = JSON.parse(raw);
    deepMerge(config.tools, tools ?? {});
    console.log(`smoke: merged ${file.slice(repoRoot.length)}`);
  }
  writeFileSync(configPath, JSON.stringify(config, null, 2));
}

/** Zod and Hono in a bundle. mctl may have neither: they cost time in every command. */
const HEAVY = /ZodError|HonoRequest/;

/**
 * Both bundles alone in a folder, as nobody has them who did not install the packages. The
 * output of `start` is read here to its end, which would never come if the hub held it.
 */
async function smokeHub() {
  const alone = join(sandbox, 'alone');
  const bundleOf = (root, app) => join(root, 'apps', app, 'dist', 'bundle');
  for (const app of ['mctl', 'hub']) {
    cpSync(bundleOf(repoRoot, app), bundleOf(alone, app), { recursive: true });
  }
  writeFileSync(join(alone, 'package.json'), '{ "version": "1.2.3" }');
  const textOf = (app) =>
    readFileSync(join(bundleOf(alone, app), 'index.js'), 'utf-8');
  assert.match(textOf('hub'), HEAVY, 'the check below looks for nothing');
  assert.doesNotMatch(textOf('mctl'), HEAVY, 'mctl has zod or Hono in it');

  // Not the fixed port: a hub of this machine can have it.
  const hubEnv = { ...env, M_CONTROL_HUB_PORT: '0' };
  delete hubEnv.M_CONTROL_STATE_DIR;
  const hub = (command, status) => {
    const args = [join(bundleOf(alone, 'mctl'), 'index.js'), 'hub', command];
    const r = spawnSync(process.execPath, args, {
      cwd,
      env: hubEnv,
      encoding: 'utf8',
      timeout: 40_000,
      killSignal: 'SIGKILL',
    });
    console.log(`\n$ mctl hub ${command}\n${r.stdout}${r.stderr}`.trimEnd());
    const what = r.error?.message ?? `exit ${r.status}`;
    assert.equal(r.status, status, `mctl hub ${command}: ${what}`);
    return r.stdout;
  };
  let address;
  try {
    hub('status', 1);
    [address] = /http:\/\/127\.0\.0\.1:\d+/.exec(hub('start', 0));
    const answer = await fetch(`${address}/api/health`, {
      signal: AbortSignal.timeout(10_000),
    });
    const health = await answer.json();
    assert.deepEqual(Object.keys(health), ['status', 'contractVersion']);
    assert.equal(health.status, 'ok');
    assert.ok(hub('status', 0).includes(address));
    assert.ok(hub('start', 0).includes(address));
  } finally {
    hub('stop', 0);
  }
  hub('status', 1);
  await assert.rejects(fetch(address, { signal: AbortSignal.timeout(10_000) }));
}

let exitCode = 0;
try {
  mctl(['--help']);
  mctl(['init']);
  mctl(['list']);
  mctl(['doctor'], { expectFail: true });
  applySmokeConfig();
  mctl(['doctor']);
  for (const [id, ...args] of SMOKE_RUN) mctl(['run', id, ...args]);
  // Rejected before the tool looks at anything on the machine.
  mctl(['run', 'agent-status', 'providers=no-such-provider'], {
    expectFail: 1,
  });
  await smokeHub();
  console.log('\nsmoke: all checks passed');
} catch (err) {
  console.error(
    `\nsmoke: FAILED — ${err instanceof Error ? err.message : String(err)}`
  );
  exitCode = 1;
} finally {
  rmSync(sandbox, { recursive: true, force: true, maxRetries: 10 });
}
process.exit(exitCode);
