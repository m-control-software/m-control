// End-to-end test of an install: the real bundle and the real tools, from a copy
// of this checkout into a throwaway HOME. `pnpm verify` runs it after the build.
// test/install*.int.test.ts cover the many ways in which an install can go wrong; this
// one shows that what is installed works without the checkout (ADR-0016).
//
// The copy has no node_modules, and the build is there already. So the pnpm that
// install.mjs calls to build is a stand-in that does nothing.
//
// Isolation: HOME/USERPROFILE, the commands (M_CONTROL_BIN_DIR) and the registry key
// of chrome-bridge are throwaway, and the PATH is never changed.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  appendFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const isWindows = process.platform === 'win32';
const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const BUNDLE = join('apps', 'mctl', 'dist', 'bundle');

if (!existsSync(join(repoRoot, BUNDLE, 'index.js'))) {
  console.error(`smoke-install: no build. Run 'pnpm build' first.`);
  process.exit(2);
}

const sandbox = mkdtempSync(join(tmpdir(), 'smoke install-'));
const checkout = join(sandbox, 'checkout');
const home = join(sandbox, 'home');
const cwd = join(sandbox, 'work');
const installed = join(home, '.m-control');
const mctlJs = join(installed, 'mctl.js');
const regKey = `HKCU\\Software\\m-control-test\\smoke-install-${process.pid}`;
const standIn = join(sandbox, 'pnpm');
for (const dir of [home, cwd, standIn]) mkdirSync(dir);
if (isWindows) writeFileSync(join(standIn, 'pnpm.cmd'), '@exit /b 0\r\n');
else writeFileSync(join(standIn, 'pnpm'), '#!/bin/sh\n', { mode: 0o755 });

const env = {
  // On Windows the name can be `Path`, and only one of the two would count.
  ...Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !/^path$/i.test(key))
  ),
  PATH: [standIn, process.env.PATH].join(delimiter),
  HOME: home,
  USERPROFILE: home,
  M_CONTROL_BIN_DIR: join(sandbox, 'bin'),
  M_CONTROL_CHROME_BRIDGE_REG_KEY: regKey,
};
delete env.M_CONTROL_TOOLS_ROOT;
delete env.M_CONTROL_STATE_DIR;

/** Runs a command, checks its exit code, and returns its output. */
function run(command, args, { input = '', status = 0, ...options } = {}) {
  console.log(`$ ${[command, ...args].join(' ')}`);
  const r = spawnSync(command, args, { cwd, env, input, ...options });
  const output = `${r.stdout}${r.stderr}${r.error ?? ''}`;
  assert.equal(r.status, status, output);
  return r.stdout;
}
const node = (args, options) => run(process.execPath, args, options);
const mctl = (...args) => node([mctlJs, ...args]).toString();

function git(...args) {
  const identity = [
    '-c',
    'user.name=Smoke',
    '-c',
    'user.email=smoke@localhost',
  ];
  return run('git', [...identity, ...args], { cwd: checkout }).toString();
}

function commitAndInstall(message) {
  git('add', '-A');
  git('commit', '-qm', message);
  const output = node([join(checkout, 'scripts', 'install.mjs')]).toString();
  const version = /^OK Switched to (\S+)/m.exec(output)?.[1];
  assert.ok(version, output);
  assert.ok(mctl('--version').startsWith(`mctl ${version}\n`));
  return version;
}

const readJson = (file) => JSON.parse(readFileSync(file, 'utf-8'));

/** The outcome of a tool, from its NDJSON. */
const outcome = (stdout) => JSON.parse(stdout.trim().split('\n').at(-1));

/** The tools that `mctl list` shows, without the rest of its output. */
const toolIds = (list) =>
  list.match(/^[a-z][a-z0-9-]+(?= +\d+\.\d+\.\d+ )/gm).sort();

/** One native message: 4 bytes with the length, then JSON. */
function nativeMessage(value) {
  const body = Buffer.from(JSON.stringify(value));
  const head = Buffer.alloc(4);
  head.writeUInt32LE(body.length);
  return Buffer.concat([head, body]);
}

function checkClaudeHook() {
  mctl('run', 'agent-status', 'setup=claude-hooks');
  const settings = readJson(join(home, '.claude', 'settings.json'));
  const { command } = settings.hooks.UserPromptSubmit[0].hooks[0];
  assert.ok(!command.includes(checkout), command);
  // As Claude Code runs it: a command line, with the event on stdin.
  const event = { session_id: 's1', hook_event_name: 'UserPromptSubmit', cwd };
  const out = run(command, [], { shell: true, input: JSON.stringify(event) });
  assert.equal(out.toString(), '', 'a hook may not write to stdout');
  const registry = readJson(join(installed, 'state', 'claude-sessions.json'));
  assert.equal(registry.sessions.s1.state, 'working');

  // A broken m-control may not get in the way of the agent.
  const pointer = join(installed, 'app', 'current.json');
  const content = readFileSync(pointer);
  writeFileSync(pointer, '{');
  const broken = spawnSync(command, { cwd, env, shell: true, input: '{}' });
  assert.equal(`${broken.stdout}${broken.stderr}${broken.status}`, '0');
  writeFileSync(pointer, content);
}

function checkChromeHost() {
  const origin = 'chrome-extension://dgngghofokeolbfnhajhdloajhbggalo/';
  // Refused before anything starts, so nothing leaves the machine.
  const input = nativeMessage({
    action: 'no-such-action',
    url: 'https://x.test/',
  });
  let out;
  if (isWindows) {
    mctl('run', 'chrome-bridge', 'action=install');
    const folder = join(installed, 'chrome-bridge');
    assert.ok(existsSync(join(folder, 'extension', 'manifest.json')));
    const host = readJson(join(folder, 'com.m_control.chrome_bridge.json'));
    assert.ok(!readFileSync(host.path, 'utf-8').includes('checkout'));
    // As Chrome starts it: cmd.exe, with the whole command line in quotes.
    out = run('cmd.exe', ['/d', '/s', '/c', `""${host.path}" ${origin}"`], {
      input,
      status: 1,
      windowsVerbatimArguments: true,
    });
  } else {
    out = node(
      [
        join(installed, 'app', 'launch.js'),
        'tools/artifacts/chrome-bridge/host/start.js',
        '--mctl',
        mctlJs,
        origin,
      ],
      { input, status: 1 }
    );
  }
  assert.match(out.subarray(4).toString(), /"ACTION_NOT_ALLOWED"/);
}

let exitCode = 0;
try {
  // Everything git knows here, also what is not committed yet, and the build.
  const list = spawnSync(
    'git',
    ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
    { cwd: repoRoot, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }
  );
  assert.equal(list.status, 0, list.stderr);
  for (const file of new Set(list.stdout.split('\0'))) {
    if (file === '' || !existsSync(join(repoRoot, file))) continue;
    mkdirSync(dirname(join(checkout, file)), { recursive: true });
    cpSync(join(repoRoot, file), join(checkout, file));
  }
  cpSync(join(repoRoot, BUNDLE), join(checkout, BUNDLE), { recursive: true });
  git('init', '-q');

  // An older installer has registered the checkout.
  mkdirSync(installed);
  const config = join(installed, 'config.json');
  const tools = join(checkout, 'tools');
  const oldConfig = {
    configVersion: 1,
    tools: {},
    paths: { toolsRoots: [tools] },
  };
  writeFileSync(config, JSON.stringify(oldConfig));

  const first = commitAndInstall('first');
  assert.deepEqual(readJson(config).paths.toolsRoots, []);
  const ids = toolIds(mctl('list'));
  assert.ok(ids.includes('hello-world') && ids.length >= 7, ids.join());

  // Another branch, or an agent that edits a tool, changes nothing.
  renameSync(tools, `${tools}-away`);
  assert.deepEqual(toolIds(mctl('list')), ids);
  for (const id of ['hello-world', 'hello-python']) {
    const event = outcome(mctl('run', id, 'name=CI', '--json'));
    assert.equal(event.type, 'result', JSON.stringify(event));
  }
  // Until B-116. The command must say so, and not look for a hub in the checkout.
  const refused = spawnSync(process.execPath, [mctlJs, 'hub', 'start'], {
    cwd,
    env,
    encoding: 'utf8',
  });
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /has no hub/);
  checkClaudeHook();
  checkChromeHost();
  renameSync(`${tools}-away`, tools);

  // An update, and back.
  appendFileSync(join(tools, 'misc', 'hello-world', 'README.md'), '\nNew.\n');
  const second = commitAndInstall('second');
  assert.notEqual(second, first);
  mctl('rollback');
  assert.ok(mctl('--version').startsWith(`mctl ${first}\n`));
  assert.deepEqual(toolIds(mctl('list')), ids);
  checkChromeHost();

  // A damaged pointer: mctl sends the user to the installer, which repairs it.
  writeFileSync(join(installed, 'app', 'current.json'), '{');
  node([mctlJs, '--version'], { status: 1 });
  node([join(checkout, 'scripts', 'install.mjs')]);
  assert.ok(mctl('--version').startsWith(`mctl ${second}\n`));

  console.log('\nsmoke-install: all checks passed');
} catch (err) {
  console.error(`\nsmoke-install: FAILED — ${err.stack}`);
  exitCode = 1;
} finally {
  if (isWindows) spawnSync('reg.exe', ['delete', regKey, '/f']);
  rmSync(sandbox, { recursive: true, force: true, maxRetries: 5 });
}
process.exit(exitCode);
