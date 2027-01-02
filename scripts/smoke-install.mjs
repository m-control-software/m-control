// End-to-end test of an install: the real bundle and the real tools, from a copy
// of this checkout into a throwaway HOME. `pnpm verify` runs it after the build.
// test/install*.int.test.ts cover the many ways in which an install can go wrong; this
// one shows that what is installed works without the checkout (ADR-0016).
//
// The copy has no node_modules, and the build is there already. So the pnpm that
// install.mjs calls to build is a stand-in that does nothing.
//
// On Windows it also makes the program of the window and of the autostart (apps/kiosk), which has to start the hub, start it again
// after a crash, leave it alone after a stop, and follow an update and a rollback while it runs. It has the window on the
// screen of the runner, so that happens only in CI. What starts at logon is never changed here: apps/mctl/test/autostart.int.test.ts.
//
// Isolation: HOME/USERPROFILE, the commands (M_CONTROL_BIN_DIR) and the registry key
// of chrome-bridge are throwaway, and the PATH is never changed. The ports of the hubs
// are free ones. Every command has a limit, because a hub that holds the output of what
// started it would keep it open for ever.

import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import {
  appendFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { request } from 'node:http';
import { createServer } from 'node:net';
import { tmpdir, userInfo } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { text } from 'node:stream/consumers';
import { setTimeout as pause } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const isWindows = process.platform === 'win32';
const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const bundleOf = (app) => join('apps', app, 'dist', 'bundle');
const APPS = ['mctl', 'hub'];

for (const app of APPS) {
  if (existsSync(join(repoRoot, bundleOf(app), 'index.js'))) continue;
  console.error(`smoke-install: no build. Run 'pnpm build' first.`);
  process.exit(2);
}

async function freePort() {
  const server = createServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  server.close();
  return port;
}

const sandbox = mkdtempSync(join(tmpdir(), 'smoke install-'));
const checkout = join(sandbox, 'checkout');
const home = join(sandbox, 'home');
const cwd = join(sandbox, 'work');
const installed = join(home, '.m-control');
const mctlJs = join(installed, 'mctl.js');
/** It covers the screen of this computer, so only CI does it. */
const hasWindow = isWindows && process.env.CI === 'true';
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
  // The same for each version, as on a real computer: the window goes on with the address.
  M_CONTROL_HUB_PORT: String(await freePort()),
  // `mctl doctor` and `mctl autostart` look there. Nothing is ever in it here.
  M_CONTROL_AUTOSTART_KEY: `${regKey}-autostart`,
};
delete env.M_CONTROL_TOOLS_ROOT;
delete env.M_CONTROL_STATE_DIR;
// Or its hub would read the real sessions of whoever runs this.
delete env.CLAUDE_CONFIG_DIR;
delete env.M_CONTROL_START_TIMES;
// The modules of PowerShell 7 break 5.1, and it finds its own.
delete env.PSModulePath;

/** Runs a command, checks its exit code, and returns its output. */
function run(command, args, { input = '', status = 0, ...options } = {}) {
  console.log(`$ ${[command, ...args].join(' ')}`);
  const r = spawnSync(command, args, {
    cwd,
    env,
    input,
    timeout: 60_000,
    killSignal: 'SIGKILL',
    ...options,
  });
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

function commitAndInstall(message, ...options) {
  git('add', '-A');
  git('commit', '-qm', message);
  const script = join(checkout, 'scripts', 'install.mjs');
  const output = node([script, ...options], { timeout: 120_000 }).toString();
  const version = /^OK Switched to (\S+)/m.exec(output)?.[1];
  assert.ok(version, output);
  assert.ok(mctl('--version').startsWith(`mctl ${version}\n`));
  return version;
}

const checkoutMctl = join(checkout, bundleOf('mctl'), 'index.js');

/** What `mctl hub status` says: its process and its version, or nothing when none runs. */
function hubOf(script) {
  const args = [script, 'hub', 'status'];
  const r = spawnSync(process.execPath, args, {
    cwd,
    env,
    encoding: 'utf8',
    timeout: 60_000,
  });
  const field = (name) => r.stdout.match(`${name}: +([^\\s,]+)`)?.[1];
  return r.status === 0
    ? {
        version: field('Version'),
        pid: field('Process'),
        address: field('Address'),
      }
    : undefined;
}

/** The hub of an installed version runs with its own page, and the one of the checkout goes on. */
async function checkHubs(version, dev) {
  const hub = hubOf(mctlJs);
  assert.equal(hub?.version, version);
  await checkPage(hub);
  assert.deepEqual(hubOf(checkoutMctl), dev);
}

/** The page names the version of its hub, and every file that it names is there. */
async function checkPage({ address, version }) {
  const get = async (path) => {
    // Not fetch(): it keeps a connection, and the hub before had the same address.
    const asked = request(new URL(path, address), {
      agent: false,
      timeout: 10_000,
    });
    asked.on('timeout', () => asked.destroy(new Error(`no answer: ${path}`)));
    asked.end();
    const [answer] = await once(asked, 'response');
    const body = await text(answer);
    assert.equal(answer.statusCode, 200, `${path} of ${version}`);
    return body;
  };
  const page = await get('/');
  assert.ok(page.includes(`content="${version}"`), page);
  const named = [...page.matchAll(/ (?:src|href)="([^"]+)"/g)];
  assert.ok(named.length >= 4, page);
  for (const [, file] of named) await get(file);
  await get('/brand/NOTICE.txt');
}

/**
 * The trial of the installer wants the whole page. The page names neither its fonts, nor its
 * notice, nor the icons of the app, so each stands for a way in which a file could be missed.
 */
function checkTrial(version) {
  const hub = join(installed, 'app', version, bundleOf('hub'));
  const trial = (status) => {
    const args = [join(hub, 'index.js'), '--check'];
    const r = spawnSync(process.execPath, args, {
      cwd,
      env,
      encoding: 'utf8',
      timeout: 60_000,
    });
    assert.equal(r.status, status, `${r.stdout}${r.stderr}`);
    return r.stderr;
  };
  const media = readdirSync(join(hub, 'page', 'media'));
  const font = media.find((name) => name.endsWith('.woff2'));
  for (const name of [
    `media/${font}`,
    'icons/maskable-512.png',
    'brand/NOTICE.txt',
    'index.html',
  ]) {
    const file = join(hub, 'page', name);
    renameSync(file, join(hub, 'away'));
    const said = trial(1);
    assert.ok(said.includes(`${name} is missing`), said);
    assert.match(said, /run the installer again/);
    renameSync(join(hub, 'away'), file);
  }
  trial(0);
}

// ----- The program of the window and of the autostart -----

const windowFolder = join(installed, 'window');
const program = join(windowFolder, 'm-control-window.exe');
const readLog = () => {
  const file = join(windowFolder, 'window.log');
  return existsSync(file) ? readFileSync(file, 'utf-8') : '';
};
/** Waits for a line in its log, behind what was there at `from`. */
async function logged(what, from = 0) {
  const end = Date.now() + 60_000;
  for (;;) {
    const found = what.exec(readLog().slice(from));
    if (found) return found;
    if (Date.now() > end)
      assert.fail(`the program does not say ${what}:\n${readLog()}`);
    await pause(100);
  }
}
const check = (status) => run(program, ['--check'], { status }).toString();
/** The version in the program, which the sources of this test set. */
const isMadeFrom = (number) =>
  readFileSync(program).includes(Buffer.from(`1.0.0.${number}`, 'utf16le'));
let step = Date.now();
function done(what) {
  console.log(`  ${((Date.now() - step) / 1000).toFixed(1)} s  ${what}`);
  step = Date.now();
}

/** Looks for windows of a console from now on. What it gives ends that, and says how many came up. */
async function lookForConsoles() {
  const hands = join(sandbox, 'hands.exe');
  run(
    `${process.env.WINDIR}\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe`,
    [
      ...['/nologo', '/platform:x64', `/out:${hands}`],
      join(repoRoot, 'apps', 'kiosk', 'test', 'Hands.cs'),
    ]
  );
  const looking = spawn(hands, ['consoles'], {
    stdio: ['pipe', 'pipe', 'inherit'],
  });
  const lines = createInterface({ input: looking.stdout })[
    Symbol.asyncIterator
  ]();
  assert.equal((await lines.next()).value, 'looking');
  return async () => {
    looking.stdin.end();
    return (await lines.next()).value;
  };
}

/** No hub runs when this begins, and the one of `version` when it ends. */
async function checkKeeper(version) {
  step = Date.now();
  assert.match(check(1), /No window: no screen was named/);
  assert.equal(hubOf(mctlJs), undefined);
  const consoles = await lookForConsoles();
  const child = spawn(program, ['--screen=\\\\.\\DISPLAY1'], {
    cwd,
    env,
    stdio: 'ignore',
  });
  await logged(/no hub runs yet, and it is started/);
  await logged(/the hub runs, and is looked after/);
  await logged(/signed in as the device/);
  assert.doesNotMatch(readLog(), /own page, because/);
  const first = hubOf(mctlJs);
  assert.equal(first.version, version);
  done('it starts the hub, and then shows the dashboard without a detour');

  let from = readLog().length;
  process.kill(Number(first.pid), 'SIGKILL');
  await logged(
    /nobody has stopped it, so it is started again \(1 of 3\)/,
    from
  );
  await logged(/the hub runs, and is looked after/, from);
  const second = hubOf(mctlJs);
  assert.notEqual(second.pid, first.pid);
  done('a hub that was ended by force is back');
  assert.equal(await consoles(), '0', 'a window of a console came up');

  from = readLog().length;
  mctl('hub', 'stop');
  await logged(/the hub was stopped, and stays so/, from);
  assert.equal(hubOf(mctlJs), undefined);
  // Started by hand: it is looked after again.
  from = readLog().length;
  mctl('hub', 'start');
  await logged(/the hub runs, and is looked after/, from);
  done(
    'after a stop it starts none, and it finds the one that the user starts'
  );

  // A start that waits is given up when the user stops the hub meanwhile.
  from = readLog().length;
  process.kill(Number(hubOf(mctlJs).pid), 'SIGKILL');
  await logged(/so it is started again \(1 of 3\)/, from);
  mctl('hub', 'stop');
  await logged(
    /the hub was stopped, and stays so|the hub runs, and is looked/,
    from
  );
  assert.doesNotMatch(readLog().slice(from), /the hub runs, and is looked/);
  assert.equal(hubOf(mctlJs), undefined);
  done('a stop wins also while the next start is waiting');
  return child;
}

/** The program is replaced while it runs, and goes on with the hub that runs. */
async function checkSwap(number, doIt) {
  const from = readLog().length;
  const given = doIt();
  await logged(
    /it ends, because it was asked to[^]*started after an update/,
    from
  );
  await logged(/the hub runs, and is looked after/, from);
  assert.ok(isMadeFrom(number), `the program is not the one of ${number}`);
  assert.ok(!existsSync(join(windowFolder, 'next')));
  return given;
}

/** The versions `back` and a new one have another program each. */
async function checkSwaps() {
  step = Date.now();
  const source = join(checkout, 'apps', 'kiosk', 'src', 'Program.cs');
  const old = readFileSync(source, 'utf-8');
  assert.ok(isMadeFrom(0));
  writeFileSync(source, old.replace('"1.0.0.0"', '"1.0.0.1"'));
  const third = await checkSwap(1, () => commitAndInstall('third'));
  done('an update replaces the program while it runs');
  await checkSwap(0, () => mctl('rollback'));
  done('and so does a rollback');

  // Nobody has the SDK any more: the hub is looked after without a window.
  rmSync(join(windowFolder, 'sdk'), { recursive: true });
  await checkSwap(1, () => mctl('rollback'));
  assert.match(check(1), /this program was made without one/);
  await logged(/there is no window: it was made without one/);
  const hub = hubOf(mctlJs);
  run(program, ['--stop']);
  assert.deepEqual(hubOf(mctlJs), hub);
  done(
    'without the SDK it has no window, and its end is not the end of the hub'
  );
  const log = readLog();
  assert.doesNotMatch(log, /FAILED|a fault|NOT SIGNED IN|#code=(?!<)/);
  assert.doesNotMatch(log, /[a-z]:\\/i);
  assert.ok(!log.includes(userInfo().username), 'the log names the user');
  // The first one has looked after the hub for most of a minute, in about 300 ms. This catches a loop of its own without a pause. One
  // that runs `mctl` again and again spends the time in other processes: apps/kiosk/test/KeeperTests.cs counts its questions.
  const used = [...log.matchAll(/It used (\d+) ms of the processor/g)];
  assert.ok(used.length > 0, 'the log does not say what the program used');
  for (const [said, ms] of used) assert.ok(Number(ms) < 3000, said);
  console.log(log.trim().replace(/^/gm, '    ').replaceAll('\r', ''));
  return third;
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

/** Written once, they run whatever version is current. Gives a check for after a switch. */
function installHooks() {
  // What checkClaudeHook() has just set up.
  const removed = mctl('hub', 'hooks', 'remove');
  assert.match(removed, /5 old hooks of agent-status taken out/);
  mctl('hub', 'hooks', 'install');
  const file = join(home, '.claude', 'settings.json');
  const written = readFileSync(file, 'utf-8');
  const [{ command, args }] = JSON.parse(written).hooks.Notification[0].hooks;
  assert.ok(!args.join().includes(checkout), args.join());
  return () => {
    assert.equal(readFileSync(file, 'utf-8'), written);
    assert.match(mctl('hub', 'hooks', 'status'), /: installed\./);
    assert.match(mctl('hub', 'hooks', 'try'), /took the event, 5 times of 5/);
    const ran = spawnSync(command, args, { cwd, env, input: '{}' });
    assert.equal(`${ran.stdout}${ran.stderr}${ran.status}`, '0');
  };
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
  for (const app of APPS) {
    const bundle = bundleOf(app);
    cpSync(join(repoRoot, bundle), join(checkout, bundle), { recursive: true });
  }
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

  const kept = process.env.WEBVIEW2_SDK_PACKAGE;
  const first = commitAndInstall(
    'first',
    ...(hasWindow ? [`--with-webview2${kept ? `=${kept}` : ''}`] : [])
  );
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
  // The hub of this version, next to one of the checkout.
  renameSync(join(checkout, 'apps'), join(checkout, 'apps-away'));
  const window = hasWindow && (await checkKeeper(first));
  mctl('hub', 'start');
  renameSync(join(checkout, 'apps-away'), join(checkout, 'apps'));
  node([checkoutMctl, 'hub', 'start'], {
    env: { ...env, M_CONTROL_HUB_PORT: '0' },
  });
  const dev = hubOf(checkoutMctl);
  assert.ok(dev);
  await checkHubs(first, dev);
  // Through the launcher, as an agent starts it, while the checkout is away.
  const tried = mctl('hub', 'hooks', 'try');
  assert.match(tried, /took the event, 5 times of 5/);
  done(/The program took[^.]*/.exec(tried)[0]);
  checkClaudeHook();
  const checkHooks = installHooks();
  checkHooks();
  checkChromeHost();
  renameSync(`${tools}-away`, tools);

  // An update, and back.
  appendFileSync(join(tools, 'misc', 'hello-world', 'README.md'), '\nNew.\n');
  const from = readLog().length;
  const second = commitAndInstall('second');
  assert.notEqual(second, first);
  if (window) {
    // The sources of the program are the same, so it goes on. It shows the page of the new version.
    step = Date.now();
    await logged(/the hub (?:answers again|has another page)/, from);
    await logged(/the dashboard is shown/, from);
    assert.equal(window.exitCode, null);
    done('the window goes on, and shows the page of the new version');
  }
  // run() has read all that the installer printed, and the hub that it started goes on.
  await checkHubs(second, dev);
  checkHooks();
  checkTrial(second);
  // Windows refuses this while a process uses anything in the folder.
  for (const version of [first, second]) {
    const folder = join(installed, 'app', version);
    renameSync(folder, `${folder}-away`);
    renameSync(`${folder}-away`, folder);
  }
  // A version from before the list of the page has none, and its hub runs all the same.
  rmSync(join(installed, 'app', first, bundleOf('hub'), 'page-files.json'));
  mctl('rollback');
  await checkHubs(first, dev);
  checkHooks();
  mctl('rollback');
  await checkHubs(second, dev);
  mctl('rollback');
  await checkHubs(first, dev);
  assert.ok(mctl('--version').startsWith(`mctl ${first}\n`));
  assert.deepEqual(toolIds(mctl('list')), ids);
  checkChromeHost();

  const last = window ? await checkSwaps() : second;

  // From here on nobody wants a hub.
  mctl('hub', 'stop');
  node([checkoutMctl, 'hub', 'stop']);

  // A damaged pointer: mctl sends the user to the installer, which repairs it.
  writeFileSync(join(installed, 'app', 'current.json'), '{');
  node([mctlJs, '--version'], { status: 1 });
  const repaired = node([join(checkout, 'scripts', 'install.mjs')]).toString();
  assert.ok(mctl('--version').startsWith(`mctl ${last}\n`));
  assert.doesNotMatch(repaired, /hub/i);
  assert.equal(hubOf(mctlJs), undefined);

  console.log('\nsmoke-install: all checks passed');
} catch (err) {
  console.error(`\nsmoke-install: FAILED — ${err.stack}\n${readLog()}`);
  exitCode = 1;
} finally {
  if (hasWindow && existsSync(program))
    spawnSync(program, ['--stop'], { env, timeout: 60_000 });
  // Also after a fault, when neither copy may work. This ends only a hub of this home, and is
  // content when there is none.
  for (const state of ['state', 'state-dev']) {
    const script = join(repoRoot, bundleOf('mctl'), 'index.js');
    spawnSync(process.execPath, [script, 'hub', 'stop'], {
      cwd,
      env: { ...env, M_CONTROL_STATE_DIR: join(installed, state) },
      timeout: 60_000,
    });
  }
  if (isWindows) spawnSync('reg.exe', ['delete', regKey, '/f']);
  rmSync(sandbox, { recursive: true, force: true, maxRetries: 5 });
}
process.exit(exitCode);
