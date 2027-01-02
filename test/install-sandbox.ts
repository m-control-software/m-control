import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, expect } from 'vitest';

/**
 * What the install*.int.test.ts files share. They run scripts/install.mjs and the
 * launchers it installs (ADR-0016) for real: from a small git repo with a stand-in for
 * the mctl bundle, into a HOME of its own. pnpm is a stand-in too: its build copies
 * apps/mctl/src and apps/hub/src to the bundle folders. Nothing here touches the PATH;
 * scripts/smoke-install.mjs does the same with the real bundle and the real tools,
 * after the build.
 *
 * The files run at the same time, so everything that a test writes, locks or starts
 * belongs to its own sandbox. The lock of an install is named after its folder.
 */

export const SCRIPTS = path.resolve(__dirname, '..', 'scripts');
export const WINDOWS = process.platform === 'win32';

/** Knows `--version`, `init` and `run`, like mctl. */
const FAKE_MCTL = `
const fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '../../../..');
const home = path.join(process.env.HOME, '.m-control');
const [command, ...args] = process.argv.slice(2);
if (fs.existsSync(path.join(root, 'tools/misc/broken/index.js'))) process.exit(3);
if (command === '--version')
  console.log('mctl ' + JSON.parse(fs.readFileSync(path.join(root, 'install.json'))).version);
if (command === 'init')
  fs.writeFileSync(path.join(home, 'config.json'), '{"configVersion":1}');
if (command === 'run' && args[0] === 'chrome-bridge') {
  fs.appendFileSync(path.join(home, 'refreshed'), path.basename(root) + '\\n');
  console.log(JSON.stringify({ type: 'result', payload: { extensionChanged: true } }));
} else if (command === 'run') require(path.join(root, 'tools/misc/demo/index.js'));
`;

/** Knows `--check`, like the hub. It never runs: FAKE_MCTL has nothing to say about `hub`. */
export const FAKE_HUB = `
const fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '../../../..');
if (process.argv[2] !== '--check') process.exit(9);
console.log('hub ' + JSON.parse(fs.readFileSync(path.join(root, 'install.json'))).version);
`;

/** Loads a file only when it is about to end, as a tool that runs for long can. */
export const demo = (text: string) => `
let input = '';
process.stdin.on('data', (chunk) => (input += chunk)).on('end', () =>
  setTimeout(() => {
    const late = require('./late.js');
    console.log(JSON.stringify([${JSON.stringify(text)}, late, input, process.argv.slice(2)]));
    process.exitCode = 5;
  }, Number(process.env.WAIT ?? 0)));
`;

// Set by useSandbox() before each test.
export let sandbox: string;
export let repo: string;
export let home: string;
export let bin: string;
export let env: NodeJS.ProcessEnv;

export const inHome = (...parts: string[]) =>
  path.join(home, '.m-control', ...parts);
export const read = (file: string) => fs.readFileSync(file, 'utf-8');
export const pointer = () => JSON.parse(read(inHome('app', 'current.json')));
export const versions = () =>
  fs
    .readdirSync(inHome('app'), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

export function write(file: string, content: string): void {
  const full = path.join(repo, file);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content);
}

export function git(...args: string[]): string {
  const identity = ['-c', 'user.name=Test', '-c', 'user.email=test@localhost'];
  const r = spawnSync('git', [...identity, ...args], {
    cwd: repo,
    encoding: 'utf8',
  });
  expect(r.status, r.stderr).toBe(0);
  return r.stdout.trim();
}

/** Commits a new demo tool. Returns the name its version will have. */
export function commit(text: string): string {
  write('tools/misc/demo/index.js', demo(text));
  git('add', '-A');
  git('commit', '-qm', text);
  // Not `git rev-parse`: a process less for each commit.
  const id = read(path.join(repo, '.git', 'refs', 'heads', 'main'));
  return `1.2.3-${id.slice(0, 7)}`;
}

/**
 * A pnpm that knows `install` and `build`, first in the PATH of `env`. The bundle
 * is what apps/mctl/src holds at this moment. A test can leave a script that runs
 * right after it, while the installer is still waiting. No Node of its own: this
 * runs twice for each install.
 */
function standInForPnpm(): string {
  const dir = path.join(sandbox, 'pnpm');
  fs.mkdirSync(dir);
  const during = path.join(dir, 'during-build.js');
  if (WINDOWS) {
    fs.writeFileSync(
      path.join(dir, 'pnpm.cmd'),
      `@echo off\r\n>>"${dir}\\calls" echo %*\r\n` +
        `if not "%~1"=="build" exit /b 0\r\n` +
        `xcopy /e /i /y /q apps\\mctl\\src apps\\mctl\\dist\\bundle >nul\r\n` +
        `xcopy /e /i /y /q apps\\hub\\src apps\\hub\\dist\\bundle >nul\r\n` +
        `if exist "${during}" "${process.execPath}" "${during}"\r\n`
    );
  } else {
    fs.writeFileSync(
      path.join(dir, 'pnpm'),
      `#!/bin/sh
echo "$*" >> '${dir}/calls'
[ "$1" = build ] || exit 0
for app in mctl hub; do
  mkdir -p apps/$app/dist/bundle && cp -R apps/$app/src/. apps/$app/dist/bundle
done
[ ! -f '${during}' ] || exec '${process.execPath}' '${during}'
`,
      { mode: 0o755 }
    );
  }
  return dir;
}

/** Runs a command in the checkout after the build, before the installer goes on. */
export function duringBuild(...command: string[]): void {
  const identity = ['-c', 'user.name=Test', '-c', 'user.email=test@localhost'];
  fs.writeFileSync(
    path.join(sandbox, 'pnpm', 'during-build.js'),
    `require('child_process').execFileSync('git', ${JSON.stringify([...identity, ...command])});`
  );
}

export const pnpmCalls = () => {
  const file = path.join(sandbox, 'pnpm', 'calls');
  return fs.existsSync(file) ? read(file).trim().split(/\s*\n/) : [];
};

export function node(script: string, args: string[] = [], input = '') {
  const r = spawnSync(process.execPath, [script, ...args], {
    cwd: sandbox,
    encoding: 'utf8',
    env,
    input,
  });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
}

export const install = (...args: string[]) =>
  node(path.join(repo, 'scripts', 'install.mjs'), args);
export const mctl = (...args: string[]) => node(inHome('mctl.js'), args, 'in');

/**
 * Gives a script of the version that is tried `ms` instead of its real limit. The process that
 * it runs in has to be one that never answers, so that no slow machine can fail for it.
 */
export function shortenTrial(argument: '--check' | '--version', ms = 1000) {
  const file = path.join(sandbox, 'short-trial.js').replaceAll('\\', '/');
  fs.writeFileSync(
    file,
    `const child = require('child_process'), real = child.spawnSync;
     if ((process.argv[1] ?? '').endsWith('install.mjs')) {
       child.spawnSync = (command, args, options) => {
         const isTrial = Array.isArray(args) && args.at(-1) === '${argument}';
         if (isTrial && !options.timeout) throw new Error('a trial without a limit');
         return real(command, args, isTrial ? { ...options, timeout: ${ms} } : options);
       };
       require('module').syncBuiltinESMExports();
     }`
  );
  env.NODE_OPTIONS = `--require "${file}"`;
}

export function installOk(): string {
  const r = install();
  expect(r.status, r.stdout + r.stderr).toBe(0);
  return r.stdout;
}

/** What the installed demo tool says: the text of its own version. */
export function running(): string {
  const r = mctl('run', 'demo');
  expect(r.status, r.stderr).toBe(5);
  return JSON.parse(r.stdout)[0];
}

/** Every file below the home, with its content. */
export function snapshot(): Record<string, string> {
  const entries = fs.readdirSync(home, {
    recursive: true,
    withFileTypes: true,
  });
  return Object.fromEntries(
    entries
      .filter((entry) => entry.isFile())
      .map((entry) => path.join(entry.parentPath, entry.name))
      .map((file) => [file, read(file)])
  );
}

/** Gives each test of a file a sandbox of its own. Call it once, at the top. */
export function useSandbox(): void {
  beforeEach(() => {
    sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'install m-control-'));
    repo = path.join(sandbox, 'repo');
    home = path.join(sandbox, 'home');
    bin = path.join(sandbox, 'bin');
    fs.mkdirSync(home);
    const PATH = [standInForPnpm(), process.env.PATH].join(path.delimiter);
    env = {
      // On Windows the name can be `Path`, and only one of the two would count.
      // With the others a hub would read the real sessions of whoever runs the tests.
      ...Object.fromEntries(
        Object.entries(process.env).filter(
          ([key]) =>
            !/^(path|CLAUDE_CONFIG_DIR|M_CONTROL_START_TIMES)$/i.test(key)
        )
      ),
      PATH,
      HOME: home,
      USERPROFILE: home,
      M_CONTROL_BIN_DIR: bin,
    };
    fs.cpSync(SCRIPTS, path.join(repo, 'scripts'), { recursive: true });
    write('.gitignore', 'dist/\n');
    write('package.json', '{ "name": "m-control", "version": "1.2.3" }');
    write('apps/mctl/src/index.js', FAKE_MCTL);
    write('apps/mctl/src/37.index.js', '// a second chunk');
    write('apps/hub/src/index.js', FAKE_HUB);
    write('apps/hook/report.js', '// what an agent runs');
    write('apps/hook/AGENTS.md', 'not installed');
    write('tools/misc/demo/late.js', `module.exports = 'late';`);
    write('tools/misc/demo/test/demo.test.ts', '// not installed');
    // Without the sample hooks, which would be copied for every test.
    git('init', '-q', '--template=', '-b', 'main');
  });

  afterEach(() => {
    fs.rmSync(sandbox, { recursive: true, force: true, maxRetries: 5 });
  });
}
