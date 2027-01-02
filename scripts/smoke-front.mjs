// "Show the terminal" and "Open the folder" on a real Windows, with the built hub and its real helper. `pnpm verify` runs it after the
// build. Only here does anything see whether the word of the hub is true.
//
//   1. A session runs in a plain console and one in Windows Terminal, each behind another window that somebody has clicked into.
//      The action for its window: the hub says `shown`, and that window is really in front.
//   2. The folder of a session, with a space, a comma, an `&` and a letter of Poland in its name: the same for the new window of Explorer.
//   3. A file in place of the folder is not run, and a drive letter of a network is not opened. Neither shows a window.
//   4. The log of the hub has the words and the milliseconds, and no folder.
//
// Windows lets a program that was started by the one in front bring windows to the front, and that would hide a helper that cannot. So
// the hub is started by Windows itself, for nobody, as at a logon.
//
// It clicks on the real screen, so it runs only in CI. With `--here` it runs on this computer: touch nothing then.
//
// Isolation: a throwaway HOME, and no real session is read. Exit codes: 0 fine or nothing to check here, 1 a problem, 2 it could not run.

import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { setTimeout as pause } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { Started } from './started.mjs';

if (process.platform !== 'win32') {
  console.log(
    'smoke-front: the two buttons are for Windows. Nothing to check.'
  );
  process.exit(0);
}
if (process.env.CI !== 'true' && !process.argv.includes('--here')) {
  console.log(
    'smoke-front: NOT RUN. It clicks on the real screen, so CI runs it. To run it here, touch nothing and use: node scripts/smoke-front.mjs --here'
  );
  process.exit(0);
}
const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const mctl = join(repoRoot, 'apps', 'mctl', 'dist', 'bundle', 'index.js');
if (!existsSync(mctl)) {
  console.error("smoke-front: there is no build. Run 'pnpm build' first.");
  process.exit(2);
}
const { askHubForSecret, hubLogFile, hubStateDir } = createRequire(
  import.meta.url
)('../packages/core/dist/index.js');

/** Longer than anything takes. */
const LIMIT = 40_000;
const began = Date.now();
const windows = process.env.SystemRoot;
const powerShell = join(
  windows,
  'System32/WindowsPowerShell/v1.0/powershell.exe'
);

const started = new Started();
const sandbox = started.add(
  () => realpathSync.native(mkdtempSync(join(tmpdir(), 'smoke front-'))),
  async (folder) => {
    for (let i = 0; i < 20 && existsSync(folder); i++) {
      try {
        rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
      } catch {
        // Explorer lets go of a folder a moment after its window.
        await pause(500);
      }
    }
  }
);
const inBox = (...names) => join(sandbox, ...names);
const port = await new Promise((resolve) => {
  const server = createServer();
  server.listen(0, '127.0.0.1', () => {
    const { port: free } = server.address();
    server.close(() => resolve(free));
  });
});
const env = {
  ...process.env,
  HOME: sandbox,
  USERPROFILE: sandbox,
  M_CONTROL_HUB_PORT: String(port),
  M_CONTROL_STATE_DIR: inBox('state'),
};
delete env.CLAUDE_CONFIG_DIR;
delete env.M_CONTROL_START_TIMES;
// The modules of PowerShell 7 break 5.1, and it finds its own.
for (const name of Object.keys(env))
  if (/^psmodulepath$/i.test(name)) delete env[name];
// The same for `askHubForSecret`, which looks for the channel by the folder.
const stateDir = hubStateDir('checkout', env);

function run(command, args, options = {}) {
  const { status, stdout, stderr } = spawnSync(command, args, {
    env,
    encoding: 'utf8',
    windowsHide: true,
    timeout: 60_000,
    ...options,
  });
  assert.equal(status, 0, `${command} ${args[0]}: ${stdout}${stderr}`);
  return stdout.trim();
}
const shell = (script) =>
  run(powerShell, ['-NoProfile', '-NonInteractive', '-Command', script]);

/** Waits until something is true, and gives it. */
async function until(what, ask) {
  const end = Date.now() + LIMIT;
  for (;;) {
    const answer = await ask();
    if (answer) return answer;
    assert.ok(Date.now() < end, `not within ${LIMIT / 1000} s: ${what}`);
    await pause(100);
  }
}
const done = (what) =>
  console.log(`  ${((Date.now() - began) / 1000).toFixed(1)} s  ${what}`);

/** The hands of a user: see apps/kiosk/test/Hands.cs. */
function startHands() {
  const file = inBox('hands.exe');
  run(join(windows, 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'), [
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
const ELSEWHERE = 'somebody types here';
const titleOf = (name) => `title-of-${name}`;

/** Started by Windows, and not by this script: see above. It gets its environment from a file. */
async function startHub() {
  const starter = inBox('start-hub.cjs');
  writeFileSync(
    starter,
    `require('child_process').spawn(process.execPath, [${JSON.stringify(mctl)}, 'hub', 'start'], ` +
      `{ env: ${JSON.stringify(env)}, windowsHide: true, stdio: 'ignore' });`
  );
  const line = `"${process.execPath}" "${starter}"`.replaceAll("'", "''");
  shell(
    `$s = New-CimInstance -ClassName Win32_ProcessStartup -ClientOnly -Property @{ ShowWindow = [uint16]0 }; ` +
      `$r = Invoke-CimMethod Win32_Process -MethodName Create -Arguments @{ CommandLine = '${line}'; ProcessStartupInformation = $s }; exit $r.ReturnValue`
  );
  const code = await until('the hub answers', async () => {
    const { outcome, secret } = await askHubForSecret(stateDir, 'code');
    return outcome === 'answered' && secret.code;
  });
  const { credential } = await send('/api/sign-in', { code });
  return credential;
}
let credential;
async function send(path, body) {
  const answer = await fetch(`http://127.0.0.1:${port}${path}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(credential && { authorization: `Bearer ${credential}` }),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });
  const given = await answer.json();
  assert.equal(answer.status, 200, JSON.stringify(given));
  return given;
}
const sessions = new Map();
/** What the board has of each session, by its project. */
function listen() {
  const socket = new globalThis.WebSocket(`ws://127.0.0.1:${port}/api/stream`);
  socket.onopen = () =>
    socket.send(JSON.stringify({ type: 'hello', credential, cursor: null }));
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    const its =
      message.type === 'snapshot'
        ? message.sessions
        : message.topic === 'sessions' && message.entity
          ? [message.entity]
          : [];
    for (const one of its) sessions.set(one.project, one);
  };
  return socket;
}

/** A process in a terminal that says it is a session of Claude Code. */
async function startSession(name, terminal) {
  const script = inBox('session.cjs');
  writeFileSync(
    script,
    `require('fs').writeFileSync(process.argv[2], process.pid + ' ' + process.ppid); setInterval(() => {}, 1e6);`
  );
  const mark = inBox(`${name}.pid`);
  const inner = ['powershell.exe', '-NoProfile', '-NoExit', '-Command'];
  // Windows Terminal is told its title before, and takes a `;` for the end of a command.
  const named =
    terminal[0] === 'wt.exe'
      ? ''
      : `$Host.UI.RawUI.WindowTitle = '${titleOf(name)}'; `;
  const words = [...terminal, ...inner, `${named}node '${script}' '${mark}'`];
  spawn(
    process.env.ComSpec,
    [
      '/d',
      '/c',
      'start',
      '""',
      ...words.map((one) => (/ /.test(one) ? `"${one}"` : one)),
    ],
    { windowsVerbatimArguments: true, windowsHide: true, stdio: 'ignore' }
  );
  const text = await until(`${name} runs`, () =>
    existsSync(mark) ? readFileSync(mark, 'utf8') : ''
  );
  const [pid, shellPid] = text.split(' ');
  started.add(
    () => shellPid,
    () => spawnSync('taskkill', ['/pid', shellPid, '/t', '/f'])
  );
  const procStart = shell(
    `(Get-Process -Id ${pid}).StartTime.ToFileTimeUtc().ToString()`
  );
  const isIn = (cwd) =>
    writeFileSync(
      inBox('.claude', 'sessions', `${pid}.json`),
      JSON.stringify({
        sessionId: name,
        cwd,
        procStart,
        entrypoint: 'cli',
        status: 'busy',
        statusUpdatedAt: Date.now(),
      })
    );
  isIn(inBox(name));
  const { id } = await until(`the board has ${name}`, () => sessions.get(name));
  return { id, isIn };
}

async function check() {
  mkdirSync(inBox('.claude', 'sessions'), { recursive: true });
  const hands = await started.add(startHands, (one) => one.end());
  // On top of every window, also of one that has the keyboard: a click always finds it.
  await hands.do('top');
  credential = await started.add(startHub, () =>
    spawnSync(process.execPath, [mctl, 'hub', 'stop'], { env })
  );
  started.add(listen, (socket) => socket.close());
  done('the hub runs, and a browser is signed in');

  /** Somebody works elsewhere. Then the action: what the hub says, and the title of the window that is in front. */
  async function act(path, id) {
    assert.equal(await hands.do('click'), ELSEWHERE);
    const start = Date.now();
    const { outcome, program } = await send(path, {
      idempotencyKey: randomUUID(),
      session: id,
    });
    const ms = Date.now() - start;
    return { outcome, program, ms, front: await hands.do('foreground') };
  }
  /** The word is right, and the window is there. A wrong word is worse than a window that stays behind, so it is told apart. */
  function assertShown({ outcome, program, front }, wanted, its) {
    const isInFront = its.test(front);
    assert.equal(
      outcome === 'shown',
      isInFront,
      `THE WORD IS WRONG: ${outcome}, and in front is "${front}"`
    );
    assert.deepEqual([outcome, program], ['shown', wanted]);
  }
  const hasTerminal =
    spawnSync('where.exe', ['wt'], { encoding: 'utf8' }).status === 0;
  // On a computer without it there is nothing to check. CI has it, and has to notice when it goes.
  assert.ok(hasTerminal || process.env.CI !== 'true', 'wt.exe is not here');
  let last;
  for (const [name, program, terminal] of [
    ['in-console', 'console', ['conhost.exe']],
    ...(hasTerminal
      ? [
          [
            'in-terminal',
            'windows-terminal',
            [
              ...['wt.exe', '-w', 'new', '--title', titleOf('in-terminal')],
              '--suppressApplicationTitle',
            ],
          ],
        ]
      : []),
  ]) {
    last = await startSession(name, terminal);
    const its = new RegExp(titleOf(name));
    for (let i = 0; i < 2; i++) {
      const shown = await act('/api/session-window', last.id);
      assertShown(shown, program, its);
      done(`${name}: shown, and it is in front. ${shown.ms} ms`);
    }
  }

  const named = 'okapi a, b & c ł';
  mkdirSync(inBox(named));
  last.isIn(inBox(named));
  // Twice: the first one is slower by seconds, and has to fit into the limit too.
  for (let i = 0; i < 2; i++) {
    const opened = await act('/api/session-folder', last.id);
    assertShown(opened, 'file-manager', /^okapi a, b & c ł/);
    shell(
      `(New-Object -ComObject Shell.Application).Windows() | Where-Object { $_.LocationName -like 'okapi*' } | ForEach-Object { $_.Quit() }`
    );
    done(`the folder: shown, and it is in front. ${opened.ms} ms`);
  }

  const ran = inBox('it-ran');
  const file = inBox('okapi.cmd');
  writeFileSync(file, `@echo ran>"${ran}"\r\n`);
  for (const [cwd, word] of [
    [file, 'no-folder'],
    [inBox('okapi-gone'), 'no-folder'],
    [`\\\\127.0.0.1\\C$`, 'not-local'],
  ]) {
    last.isIn(cwd);
    const { outcome, program, front } = await act(
      '/api/session-folder',
      last.id
    );
    assert.deepEqual([outcome, program, front], [word, null, ELSEWHERE]);
  }
  const letter = ['X:', 'Y:', 'Z:'].find((one) => !existsSync(`${one}\\`));
  const isMapped =
    spawnSync('net', ['use', letter, '\\\\127.0.0.1\\C$']).status === 0;
  if (isMapped) {
    started.add(
      () => letter,
      () => spawnSync('net', ['use', letter, '/delete', '/y'])
    );
    last.isIn(`${letter}\\Windows`);
    const { outcome } = await act('/api/session-folder', last.id);
    assert.equal(outcome, 'not-local');
  }
  assert.ok(isMapped || process.env.CI !== 'true', 'no letter of a network');
  await pause(500);
  assert.ok(!existsSync(ran), 'THE FILE WAS RUN');
  done('a file, a folder that is gone and a network: nothing is started');

  const log = readFileSync(hubLogFile(stateDir), 'utf8');
  assert.doesNotMatch(log, /okapi|title-of/);
  const lines = log
    .split('\n')
    .filter((line) => /"session-(window|folder)"/.test(line));
  assert.ok(lines.length >= 9, `the log has only ${lines.length} lines`);
  console.log(lines.join('\n').replace(/^/gm, '    '));
}

try {
  await started.during(check);
  console.log('smoke-front: OK');
  process.exit(0);
} catch (err) {
  console.error(`smoke-front: ${err.stack ?? err}`);
  const log = hubLogFile(stateDir);
  if (existsSync(log)) console.error(readFileSync(log, 'utf8'));
  process.exit(1);
}
