import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PathKey } from './user-path';

/**
 * scripts/check-node.mjs and check-pnpm.mjs, which both installers run before
 * they change anything, and the installers themselves up to their first failure.
 */

const SCRIPTS = path.resolve(__dirname, '..', 'scripts');

const [major, minor] = process.versions.node.split('.').map(Number);
const running = `${major}.${minor}`;

describe('check-node', () => {
  let root: string;

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'check-node-'));
    fs.mkdirSync(path.join(root, 'scripts'));
    fs.copyFileSync(
      path.join(SCRIPTS, 'check-node.mjs'),
      path.join(root, 'scripts', 'check-node.mjs')
    );
  });

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  /** Runs the check in a repo whose package.json asks for `needed`. */
  function check(needed: string) {
    fs.writeFileSync(
      path.join(root, 'package.json'),
      JSON.stringify({ engines: { node: `>=${needed}` } })
    );
    return spawnSync(
      process.execPath,
      [path.join(root, 'scripts', 'check-node.mjs')],
      { encoding: 'utf8' }
    );
  }

  it.each([
    ['the same version', running],
    ['a newer major version than needed', `${major - 1}.999`],
    ['any of that major version when no more is asked', `${major}`],
  ])('accepts %s', (_label, needed) => {
    const r = check(needed);
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain(process.version);
  });

  it.each([
    ['major', `${major + 1}`],
    ['minor', `${major}.${minor + 1}`],
  ])(
    'refuses an older %s version, and says what is needed',
    (_what, needed) => {
      const r = check(needed);
      expect(r.status).toBe(1);
      expect(r.stderr).toContain(`Node.js ${needed} or newer`);
      expect(r.stderr).toContain(process.version);
    }
  );
});

/**
 * The installer of this platform, run for real in a copy with a HOME of its own
 * and a stand-in for pnpm. install.ps1 gets a registry key of its own, because the
 * user's PATH is not in that HOME (see add-to-path.int.test.ts). What scripts/install.mjs does is tested in
 * install*.int.test.ts.
 */
describe('the installer', () => {
  const WINDOWS = process.platform === 'win32';
  const PINNED = '77.1.0';

  let sandbox: string;
  let repo: string;
  let home: string;
  let bin: string;
  let log: string;
  let pathKey: PathKey;

  beforeEach(() => {
    pathKey = new PathKey();
    sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'installer '));
    repo = path.join(sandbox, 'repo');
    home = path.join(sandbox, 'home');
    bin = path.join(sandbox, 'bin');
    log = path.join(sandbox, 'pnpm.log');
    for (const dir of [home, bin]) fs.mkdirSync(dir);
    fs.cpSync(SCRIPTS, path.join(repo, 'scripts'), { recursive: true });
    writeManifest(running);
    fs.writeFileSync(path.join(repo, '.gitignore'), 'dist/\n');
    const identity = [
      '-c',
      'user.name=Test',
      '-c',
      'user.email=test@localhost',
    ];
    for (const args of [
      ['init', '-q'],
      // Or a commit starts it in the background, and snapshot() meets its lock.
      ['config', 'maintenance.auto', 'false'],
      ['add', '-A'],
      [...identity, 'commit', '-qm', 'one'],
    ]) {
      const r = spawnSync('git', args, { cwd: repo, encoding: 'utf8' });
      expect(r.status, r.stderr).toBe(0);
    }
  });

  afterEach(() => {
    if (WINDOWS) pathKey.remove();
    fs.rmSync(sandbox, { recursive: true, force: true });
  });

  function writeManifest(node: string) {
    fs.writeFileSync(
      path.join(repo, 'package.json'),
      JSON.stringify({
        name: 'm-control',
        version: '1.2.3',
        engines: { node: `>=${node}` },
        packageManager: `pnpm@${PINNED}`,
      })
    );
  }

  /**
   * A pnpm that logs its arguments, knows its version and fails at one command.
   * When it is not the pinned one, it says why, as pnpm 11 does.
   */
  function standIn(version: string, failsAt: string) {
    const warning = version === PINNED ? '' : 'WARN Cannot use the pinned one';
    if (!WINDOWS) {
      fs.writeFileSync(
        path.join(bin, 'pnpm'),
        `#!/bin/sh\necho "$*" >> '${log}'\n` +
          `case "$1" in --version) echo ${version}; echo '${warning}' >&2;; ${failsAt}) exit 7;; esac\n`,
        { mode: 0o755 }
      );
      return;
    }
    // Like npm and Corepack: PowerShell takes the .ps1, everything else the .cmd.
    fs.writeFileSync(
      path.join(bin, 'pnpm.ps1'),
      `Add-Content -LiteralPath '${log}' -Value "$args"\r\n` +
        `if ($args[0] -eq '--version') { '${version}' }\r\n` +
        `if ($args[0] -eq '${failsAt}') { exit 7 }\r\nexit 0\r\n`
    );
    fs.writeFileSync(
      path.join(bin, 'pnpm.cmd'),
      `@echo off\r\n>>"${log}" echo %*\r\n` +
        `if "%~1"=="--version" echo ${version}\r\n` +
        `if "%~1"=="--version" >&2 echo.${warning}\r\n` +
        `if "%~1"=="${failsAt}" exit /b 7\r\nexit /b 0\r\n`
    );
  }

  const calls = () =>
    fs.existsSync(log)
      ? fs
          .readFileSync(log, 'utf-8')
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter((line) => line !== '')
      : [];

  /** Everything below `dir`: folders, and files with their content. */
  function snapshot(dir: string): Record<string, string> {
    const entries = fs.readdirSync(dir, { recursive: true }) as string[];
    return Object.fromEntries(
      entries.sort().map((rel) => {
        const file = path.join(dir, rel);
        const isDir = fs.statSync(file).isDirectory();
        return [rel, isDir ? '(folder)' : fs.readFileSync(file, 'utf-8')];
      })
    );
  }

  function runInstaller() {
    const searched = [bin, path.dirname(process.execPath), process.env.PATH];
    const PATH = searched.join(path.delimiter);
    // Windows PowerShell 5.1, which is what a double click or `powershell` runs.
    const [command, args] = WINDOWS
      ? [
          'powershell',
          '-NoProfile -NonInteractive -ExecutionPolicy Bypass -File'.split(' '),
        ]
      : ['bash', []];
    const script = WINDOWS
      ? ['install.ps1', '-PathKey', pathKey.name]
      : ['install.sh'];
    // M_CONTROL_BIN_DIR would put the commands outside of this HOME, and the
    // modules of PowerShell 7 break 5.1.
    const inherited = Object.fromEntries(
      Object.entries(process.env).filter(
        ([key]) => !/^(PATH|PSModulePath|M_CONTROL_.*)$/i.test(key)
      )
    );
    const r = spawnSync(
      command,
      [...args, path.join(repo, 'scripts', script[0]), ...script.slice(1)],
      {
        cwd: repo,
        encoding: 'utf8',
        env: {
          ...inherited,
          HOME: home,
          USERPROFILE: home,
          PATH,
          ...(WINDOWS && {
            PSModulePath: `${process.env.SystemRoot}\\System32\\WindowsPowerShell\\v1.0\\Modules`,
          }),
        },
      }
    );
    return { status: r.status, output: r.stdout + r.stderr };
  }

  /** Runs it, and checks that it failed and left everything as it was. */
  function expectStop(): string {
    const before = snapshot(repo);
    const { status, output } = runInstaller();
    expect(status, output).not.toBe(0);
    expect(status, output).not.toBeNull();
    expect(output).not.toContain('Complete');
    // PowerShell itself may leave an AppData.
    expect(fs.readdirSync(home).filter((name) => name !== 'AppData')).toEqual(
      []
    );
    expect(snapshot(repo)).toEqual(before);
    return output;
  }

  /** What `pnpm build` would leave: stand-ins for mctl and the hub. */
  function build() {
    const install = `const fs = require('fs'), path = require('path');
       const file = path.resolve(__dirname, '../../../../install.json');
       const { version } = JSON.parse(fs.readFileSync(file));`;
    const programs = {
      mctl: `if (process.argv[2] === '--version') console.log('mctl ' + version);
       else if (process.argv[2] === 'init')
         fs.writeFileSync(path.resolve(file, '../../../config.json'), '{}');`,
      hub: `if (process.argv[2] === '--check') console.log('hub ' + version);`,
    };
    for (const [name, code] of Object.entries(programs)) {
      const bundle = path.join(repo, 'apps', name, 'dist', 'bundle');
      fs.mkdirSync(bundle, { recursive: true });
      fs.writeFileSync(path.join(bundle, 'index.js'), `${install}\n${code}`);
    }
  }

  it('installs the build, and says how to go on', () => {
    standIn(PINNED, 'nothing');
    build();
    if (WINDOWS) pathKey.set('REG_EXPAND_SZ', '%SystemRoot%\\tools');
    const { status, output } = runInstaller();
    expect(status, output).toBe(0);
    expect(calls()).toEqual([
      '--version',
      'install --frozen-lockfile',
      'build',
    ]);
    expect(output).toMatch(/OK Switched to 1\.2\.3-[0-9a-f]{7}/);
    expect(output).toContain('Installation Complete!');
    expect(output).toContain('mctl rollback');
    const installed = path.join(home, '.m-control');
    if (WINDOWS) {
      expect(pathKey.get()).toEqual({
        type: 'REG_EXPAND_SZ',
        value: `%SystemRoot%\\tools;${installed}`,
      });
    }
    const { current } = JSON.parse(
      fs.readFileSync(path.join(installed, 'app', 'current.json'), 'utf-8')
    );
    const command = WINDOWS
      ? spawnSync('cmd.exe', ['/d', '/c', 'mctl', '--version'], {
          cwd: installed,
          encoding: 'utf8',
          env: { ...process.env, USERPROFILE: home },
        })
      : spawnSync(path.join(home, '.local', 'bin', 'mctl'), ['--version'], {
          encoding: 'utf8',
        });
    expect(command.stdout, command.stderr).toBe(`mctl ${current}\n`);
  }, 60_000);

  it('stops when there is no build to install', () => {
    standIn(PINNED, 'nothing');
    expect(expectStop()).toContain('pnpm build left nothing');
  }, 60_000);

  it('changes nothing when the checkout has uncommitted changes', () => {
    standIn(PINNED, 'install');
    fs.mkdirSync(path.join(repo, 'tools'));
    fs.writeFileSync(path.join(repo, 'tools', 'draft.js'), '');
    expect(expectStop()).toContain('tools/draft.js');
    expect(calls()).toEqual(['--version']);
  }, 60_000);

  it('changes nothing when Node is too old', () => {
    standIn(PINNED, 'install');
    // Makes the Node that runs this test an old one.
    writeManifest('999.1');
    expect(expectStop()).toContain('Node.js 999.1 or newer');
    expect(calls()).toEqual([]);
  }, 60_000);

  it('changes nothing when pnpm is another version, and says how to get it', () => {
    standIn('9.15.9', 'install');
    const output = expectStop();
    expect(output).toContain(`pnpm ${PINNED} is needed, found 9.15.9`);
    expect(output).toContain('WARN Cannot use the pinned one');
    expect(output).toContain('npx get-pnpm');
    expect(calls()).toEqual(['--version']);
  }, 60_000);

  // PowerShell goes on after a program that fails, unless the script checks.
  it('stops when `pnpm install` fails', () => {
    standIn(PINNED, 'install');
    expectStop();
    expect(calls()).toEqual(['--version', 'install --frozen-lockfile']);
  }, 60_000);

  it('stops when `pnpm build` fails', () => {
    standIn(PINNED, 'build');
    expectStop();
    expect(calls()).toEqual([
      '--version',
      'install --frozen-lockfile',
      'build',
    ]);
  }, 60_000);
});

describe('check-pnpm', () => {
  it('says how to get pnpm when there is none', () => {
    const windows = process.env.SystemRoot;
    const r = spawnSync(
      process.execPath,
      [path.join(SCRIPTS, 'check-pnpm.mjs')],
      {
        encoding: 'utf8',
        env: {
          PATH: windows ? path.join(windows, 'System32') : '/nowhere',
          SystemRoot: windows,
          ComSpec: process.env.ComSpec,
        },
      }
    );
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/^FAIL pnpm \d+\.\d+\.\d+ is needed, but /);
    expect(r.stderr).toContain('npx get-pnpm');
  });
});

it.each(['install.ps1', 'install.sh'])('%s names no Node version', (name) => {
  expect(fs.readFileSync(path.join(SCRIPTS, name), 'utf-8')).not.toMatch(
    /Node\.js \d/
  );
});
