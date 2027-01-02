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
//   7. the hub: start, ask, sign in, open its stream, remove that browser and stop, from a folder without node_modules,
//      and a demo hub next to it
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
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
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

// What `pnpm build` has made of the client of the local channel, as mctl has it.
const { askHubForSecret } = createRequire(import.meta.url)(
  '../packages/core/dist/index.js'
);

const sandbox = mkdtempSync(join(tmpdir(), 'mctl-smoke-'));
const home = join(sandbox, 'home');
const cwd = join(sandbox, 'work');
for (const dir of [home, cwd]) mkdirSync(dir, { recursive: true });
const env = { ...process.env, HOME: home, USERPROFILE: home };
delete env.M_CONTROL_TOOLS_ROOT;
// Or its hub would read the real sessions of whoever runs this.
delete env.CLAUDE_CONFIG_DIR;
delete env.M_CONTROL_START_TIMES;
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

/** The gate of the bundle, and a code that the hub hands out over its local channel. */
async function smokeSignIn(address, stateDir) {
  const ask = async (path, headers = {}, body = undefined) => {
    const answer = await fetch(address + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        ...(body && { 'content-type': 'application/json' }),
        ...headers,
      },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
    return { status: answer.status, body: await answer.json() };
  };
  assert.equal((await ask('/api/none')).status, 401);
  const foreign = { origin: 'http://127.0.0.1:4200' };
  assert.equal((await ask('/api/health', foreign)).status, 403);

  const { outcome, secret } = await askHubForSecret(stateDir, 'code');
  assert.equal(outcome, 'answered', 'the hub hands out no code');
  const { status, body } = await ask('/api/sign-in', {}, { code: secret.code });
  assert.equal(status, 200, `the sign-in ended with ${status}`);
  const signedIn = { authorization: `Bearer ${body.credential}` };
  // Signed in, so it is told that there is no such route.
  assert.equal((await ask('/api/none', signedIn)).status, 404);
  await smokeStream(address, body.credential);
  return async () => (await ask('/api/none', signedIn)).status;
}

/** A WebSocket to the bundle: only here does the packed `ws` speak. */
async function smokeStream(address, credential) {
  const url = `${address.replace('http', 'ws')}/api/stream`;
  const socket = new globalThis.WebSocket(url);
  const types = [];
  const code = await new Promise((resolve, reject) => {
    const late = () => reject(new Error(`the stream said only: ${types}`));
    const timer = setTimeout(late, 10_000);
    socket.onopen = () =>
      socket.send(JSON.stringify({ type: 'hello', credential, cursor: null }));
    socket.onmessage = ({ data }) => {
      types.push(JSON.parse(data).type);
      // A second message is one too many.
      if (types.length === 2) socket.send('{}');
    };
    socket.onclose = (event) => {
      clearTimeout(timer);
      resolve(event.code);
    };
  });
  assert.deepEqual(types, ['start', 'snapshot']);
  assert.equal(code, 4400, `the stream was closed with ${code}`);
}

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
  // No bundle: an agent runs the file as it is.
  cpSync(
    join(repoRoot, 'apps/hook/report.js'),
    join(alone, 'apps/hook/report.js')
  );
  writeFileSync(join(alone, 'package.json'), '{ "version": "1.2.3" }');
  const textOf = (app) =>
    readFileSync(join(bundleOf(alone, app), 'index.js'), 'utf-8');
  assert.match(textOf('hub'), HEAVY, 'the check below looks for nothing');
  assert.match(
    readFileSync(
      join(bundleOf(alone, 'hub'), 'THIRD-PARTY-NOTICES.txt'),
      'utf-8'
    ),
    /estruyf\/seshboard[^]*MIT License[^]*WITHOUT WARRANTY OF ANY KIND/,
    'the licence of what the hub has from Seshboard is not next to it'
  );
  assert.doesNotMatch(textOf('mctl'), HEAVY, 'mctl has zod or Hono in it');

  // Not the fixed ports: a hub of this machine can have it.
  const hubEnv = { ...env, M_CONTROL_HUB_PORT: '0', M_CONTROL_DEMO_PORT: '0' };
  delete hubEnv.M_CONTROL_STATE_DIR;
  const hub = (command, status) => {
    const args = [
      join(bundleOf(alone, 'mctl'), 'index.js'),
      'hub',
      ...command.split(' '),
    ];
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
    const ask = await smokeSignIn(
      address,
      join(home, '.m-control', 'state-dev')
    );
    const [, id] = /^ {2}([0-9a-f]{8}) {2}browser /m.exec(hub('devices', 0));
    assert.match(hub(`devices remove ${id}`, 0), /is signed out/);
    assert.equal(await ask(), 401, 'a removed browser still gets in');
    assert.match(hub('devices', 0), /No browser is signed in/);
    hub(`devices remove ${id}`, 1);
    assert.ok(hub('status', 0).includes(address));
    assert.ok(hub('start', 0).includes(address));
    assert.match(hub('hooks try', 0), /took the event, 5 times of 5/);
    smokeHookSettings(hub);
    // The demo next to it: the scenes are in the bundle, and each command means its own.
    assert.match(hub('start --demo', 0), /made up/);
    assert.match(hub('status', 0), /A demo hub runs too/);
    hub('stop --demo', 0);
    assert.ok(hub('status', 0).includes(address));
  } finally {
    hub('stop --demo', 0);
    hub('stop', 0);
  }
  hub('status', 1);
  await assert.rejects(fetch(address, { signal: AbortSignal.timeout(10_000) }));
}

/** The hooks in the settings of Claude Code: written, shown and taken out again. */
function smokeHookSettings(hub) {
  const file = join(home, '.claude', 'settings.json');
  const before = '{\n  "model": "x"\n}\n';
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, before);
  hub('hooks install', 1);
  assert.equal(readFileSync(file, 'utf-8'), before);
  // The hooks run the installed m-control, which a smoke of the bundle does not have.
  const launcher = join(home, '.m-control', 'app', 'launch.js');
  mkdirSync(dirname(launcher), { recursive: true });
  writeFileSync(launcher, '');
  assert.match(hub('hooks install', 0), /2 hooks added/);
  assert.ok(readFileSync(file, 'utf-8').includes(JSON.stringify(launcher)));
  assert.match(hub('hooks status', 0), /: installed\./);
  assert.match(hub('hooks install', 0), /installed already/);
  assert.match(hub('hooks remove', 0), /2 hooks taken out/);
  assert.equal(readFileSync(file, 'utf-8'), before);
  rmSync(dirname(launcher), { recursive: true });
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
