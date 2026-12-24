import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

/**
 * scripts/check-node.mjs and check-pnpm.mjs, which both installers run before
 * they change anything, and the installers themselves up to their first failure.
 */

const SCRIPTS = path.resolve(__dirname, '..', 'scripts');

const running = Number(process.versions.node.split('.')[0]);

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

  /** Runs the check in a repo whose .nvmrc asks for `major`. */
  function check(major: number) {
    fs.writeFileSync(path.join(root, '.nvmrc'), `${major}\n`);
    return spawnSync(
      process.execPath,
      [path.join(root, 'scripts', 'check-node.mjs')],
      { encoding: 'utf8' }
    );
  }

  it.each([
    ['the same major version', running],
    ['a newer one than needed', running - 1],
  ])('accepts %s', (_label, needed) => {
    const r = check(needed);
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain(process.version);
  });

  it('refuses an older one, and says what is needed and what was found', () => {
    const r = check(running + 1);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain(`Node.js ${running + 1} or newer`);
    expect(r.stderr).toContain(process.version);
  });
});

/**
 * The installer of this platform, run for real in a copy with a HOME of its own
 * and a stand-in for pnpm. It gets as far as the first failure and no further:
 * the stand-in builds nothing, so there is never a bundle to install, and the
 * user's PATH, which install.ps1 changes after that, stays as it is.
 */
describe('the installer', () => {
  const WINDOWS = process.platform === 'win32';
  const PINNED = '77.1.0';

  let sandbox: string;
  let repo: string;
  let home: string;
  let bin: string;
  let log: string;

  beforeEach(() => {
    sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'installer '));
    repo = path.join(sandbox, 'repo');
    home = path.join(sandbox, 'home');
    bin = path.join(sandbox, 'bin');
    log = path.join(sandbox, 'pnpm.log');
    for (const dir of [home, bin]) fs.mkdirSync(dir);
    fs.cpSync(SCRIPTS, path.join(repo, 'scripts'), { recursive: true });
    fs.writeFileSync(path.join(repo, '.nvmrc'), `${running}\n`);
    fs.writeFileSync(
      path.join(repo, 'package.json'),
      JSON.stringify({ packageManager: `pnpm@${PINNED}` })
    );
  });

  afterEach(() => {
    fs.rmSync(sandbox, { recursive: true, force: true });
  });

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

  /** Runs it, and checks that it failed and left everything as it was. */
  function expectStop(): string {
    const before = snapshot(repo);
    const searched = [bin, path.dirname(process.execPath), process.env.PATH];
    const PATH = searched.join(path.delimiter);
    // Windows PowerShell 5.1, which is what a double click or `powershell` runs.
    const [command, args] = WINDOWS
      ? [
          'powershell',
          '-NoProfile -NonInteractive -ExecutionPolicy Bypass -File'.split(' '),
        ]
      : ['bash', []];
    const script = WINDOWS ? 'install.ps1' : 'install.sh';
    // M_CONTROL_INSTALL_PATH and M_CONTROL_BIN_DIR would move the installation
    // out of this HOME, and the modules of PowerShell 7 break 5.1.
    const inherited = Object.fromEntries(
      Object.entries(process.env).filter(
        ([key]) => !/^(PATH|PSModulePath|M_CONTROL_.*)$/i.test(key)
      )
    );
    const r = spawnSync(
      command,
      [...args, path.join(repo, 'scripts', script)],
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
    const output = r.stdout + r.stderr;
    expect(r.status, output).not.toBe(0);
    expect(r.status, output).not.toBeNull();
    expect(output).not.toContain('Complete');
    // PowerShell itself may leave an AppData.
    expect(fs.readdirSync(home).filter((name) => name !== 'AppData')).toEqual(
      []
    );
    expect(snapshot(repo)).toEqual(before);
    return output;
  }

  it('changes nothing when Node is too old', () => {
    standIn(PINNED, 'install');
    // Makes the Node that runs this test an old one.
    fs.writeFileSync(path.join(repo, '.nvmrc'), '999\n');
    expect(expectStop()).toContain('Node.js 999 or newer');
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
