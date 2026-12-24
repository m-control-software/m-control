import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

/** scripts/check-node.mjs, which both installers run before they change anything. */

const SCRIPTS = path.resolve(__dirname, '..', 'scripts');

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

  const running = Number(process.versions.node.split('.')[0]);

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

// Runs for real, but only up to the failed check, with a HOME of its own.
describe.skipIf(process.platform === 'win32')('install.sh', () => {
  let sandbox: string;

  beforeEach(() => {
    sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'install-sh-'));
  });

  afterEach(() => {
    fs.rmSync(sandbox, { recursive: true, force: true });
  });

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

  it('changes nothing when Node is too old', () => {
    const repo = path.join(sandbox, 'repo');
    const home = path.join(sandbox, 'home');
    const bin = path.join(sandbox, 'bin');
    fs.mkdirSync(home);
    fs.cpSync(SCRIPTS, path.join(repo, 'scripts'), { recursive: true });
    // Makes the Node that runs this test an old one.
    fs.writeFileSync(path.join(repo, '.nvmrc'), '999\n');
    // If the check is broken, this keeps a real install from starting.
    const yarnCalled = path.join(sandbox, 'yarn-called');
    fs.mkdirSync(bin);
    fs.writeFileSync(
      path.join(bin, 'yarn'),
      `#!/bin/sh\necho "$@" >> '${yarnCalled}'\nexit 1\n`,
      { mode: 0o755 }
    );
    const before = snapshot(repo);

    const r = spawnSync('bash', [path.join(repo, 'scripts', 'install.sh')], {
      cwd: repo,
      encoding: 'utf8',
      // Nothing else from the environment: M_CONTROL_INSTALL_PATH and
      // M_CONTROL_BIN_DIR would move the installation out of this HOME.
      env: {
        HOME: home,
        PATH: [bin, path.dirname(process.execPath), process.env.PATH].join(
          path.delimiter
        ),
      },
    });

    expect(r.status, r.stderr).toBe(1);
    expect(r.stderr).toContain('Node.js 999 or newer');
    expect(fs.existsSync(yarnCalled)).toBe(false);
    expect(snapshot(home)).toEqual({});
    expect(snapshot(repo)).toEqual(before);
  });
});

// install.ps1 never runs in a test: it changes the PATH of the user.
describe('install.ps1', () => {
  it('stops on a failed Node check, in the text before its first yarn install', () => {
    const text = fs.readFileSync(path.join(SCRIPTS, 'install.ps1'), 'utf-8');
    const check =
      /^node \(Join-Path \$PSScriptRoot "check-node\.mjs"\)\r?\nif \(\$LASTEXITCODE -ne 0\) \{ exit 1 \}$/m;
    const install = /^\s*yarn install$/m;
    expect(text).toMatch(check);
    expect(text).toMatch(install);
    expect(text.search(check)).toBeLessThan(text.search(install));
  });
});

it.each(['install.ps1', 'install.sh'])('%s names no Node version', (name) => {
  expect(fs.readFileSync(path.join(SCRIPTS, name), 'utf-8')).not.toMatch(
    /Node\.js \d/
  );
});
