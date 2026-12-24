import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { pathToFileURL } from 'url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

/**
 * The repo is on pnpm (D-03 in docs/ROADMAP.md), at the one version that
 * package.json names. These checks keep the old package manager out, and the
 * strictness that was the reason to leave it.
 */

const REPO_ROOT = path.resolve(__dirname, '..');
const read = (rel: string) =>
  fs.readFileSync(path.join(REPO_ROOT, rel), 'utf-8');

/** `pnpm-workspace.yaml` without its comments. */
const settings = read('pnpm-workspace.yaml').replace(/^\s*#.*\n/gm, '');

describe('the old package manager', () => {
  // Written like this so that the search does not find itself.
  const OLD = /ya[r]n/i;

  // Records of what was true when they were written.
  const HISTORY = [/^CHANGELOG\.md$/, /^docs\/archive\//, /^docs\/adr\//];

  /** The part of a tracked file that describes how things are now. */
  function current(file: string): string {
    const text = read(file);
    // The row of the decision itself.
    if (file === 'docs/ROADMAP.md') return text.replace(/^\| D-03 \|.*$/m, '');
    if (file !== 'BACKLOG.md') return text;
    // Conventions, and the items nobody has started. The owner's checks name
    // the old commands on purpose: some run on a commit from before the switch.
    const [conventions] = text.split(/^## Waiting for the owner$/m);
    const open = text
      .split(/^(?=#{2,3} )/m)
      .filter((part) => /^### .+\n`(todo|blocked|idea)`/.test(part));
    expect(open).not.toEqual([]);
    return [conventions, ...open].join('');
  }

  it('is named in history only', () => {
    const r = spawnSync('git', ['ls-files', '-z'], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
    });
    expect(r.status, r.stderr).toBe(0);
    const files = r.stdout
      .split('\0')
      .filter((f) => f !== '' && fs.existsSync(path.join(REPO_ROOT, f)));
    expect(files).toContain('package.json');
    const found = files.filter(
      (f) =>
        !HISTORY.some((h) => h.test(f)) && (OLD.test(f) || OLD.test(current(f)))
    );
    expect(found).toEqual([]);
  });
});

describe('pnpm', () => {
  const pinned: string = JSON.parse(read('package.json')).packageManager;

  it('is pinned to one exact version', () => {
    expect(pinned).toMatch(/^pnpm@\d+\.\d+\.\d+$/);
  });

  // CI, the session hook and the installers read it from package.json.
  it('has its version written nowhere else', () => {
    const version = pinned.split('@')[1];
    for (const file of [
      '.github/workflows/ci.yml',
      '.github/workflows/copilot-setup-steps.yml',
      '.claude/hooks/session-start.mjs',
      'scripts/check-pnpm.mjs',
      'scripts/install.ps1',
      'scripts/install.sh',
      'pnpm-workspace.yaml',
    ]) {
      expect(read(file), file).not.toContain(version);
    }
  });

  it('keeps node_modules strict', () => {
    expect(settings).not.toMatch(/hoist|nodeLinker/i);
    expect(fs.existsSync(path.join(REPO_ROOT, '.npmrc'))).toBe(false);
  });

  it('runs no install script that is not named', () => {
    expect(settings).not.toMatch(/dangerouslyAllowAllBuilds|strictDepBuilds/);
  });

  it('waits 7 days for a new version, and exempts exact versions only', () => {
    expect(settings).toMatch(/^minimumReleaseAge: 10080$/m);
    expect(settings).not.toMatch(
      /minimumReleaseAge(Strict|IgnoreMissingTime)|trustLockfile/
    );
    const exempt =
      /^minimumReleaseAgeExclude:\n((?: +- .+\n?)+)/m.exec(settings)?.[1] ?? '';
    for (const [, entry] of exempt.matchAll(/- (.+)/g)) {
      expect(entry).toMatch(/^'.+@\d+\.\d+\.\d+'$/);
    }
  });

  it('refuses to install on a Node.js that is too old', () => {
    expect(settings).toMatch(/^engineStrict: true$/m);
  });
});

describe('scripts/run-pnpm.mjs', () => {
  let dir: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'run-pnpm-'));
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  /** Calls runPnpm(args) in a Node of its own, with only `dir` for pnpm. */
  function run(args: string[]) {
    const script = path.join(REPO_ROOT, 'scripts', 'run-pnpm.mjs');
    const url = JSON.stringify(pathToFileURL(script).href);
    const code =
      `import { runPnpm } from ${url};` +
      `const r = runPnpm(${JSON.stringify(args)}, { encoding: 'utf8' });` +
      `process.stdout.write(r.stdout ?? ''); process.exit(r.status ?? 99);`;
    const windows = process.env.SystemRoot;
    return spawnSync(
      process.execPath,
      ['--input-type=module', '--eval', code],
      {
        encoding: 'utf8',
        env: {
          PATH: windows
            ? `${dir};${path.join(windows, 'System32')}`
            : `${dir}:/usr/bin:/bin`,
          PATHEXT: process.env.PATHEXT,
          SystemRoot: windows,
          ComSpec: process.env.ComSpec,
        },
      }
    );
  }

  const ARGS = ['--filter', '@m-control/core', 'run', 'build'];

  it.skipIf(process.platform === 'win32')('passes arguments and status', () => {
    fs.writeFileSync(path.join(dir, 'pnpm'), '#!/bin/sh\necho "$*"\nexit 3\n', {
      mode: 0o755,
    });
    const r = run(ARGS);
    expect(r.stdout).toBe(`${ARGS.join(' ')}\n`);
    expect(r.status, r.stderr).toBe(3);
  });

  describe.runIf(process.platform === 'win32')('on Windows', () => {
    // npm and Corepack write all three next to each other.
    it('starts a pnpm.cmd, without a deprecation warning', () => {
      fs.writeFileSync(
        path.join(dir, 'pnpm.cmd'),
        '@echo off\r\necho %*\r\nexit /b 3\r\n'
      );
      fs.writeFileSync(path.join(dir, 'pnpm.ps1'), 'exit 4\r\n');
      fs.writeFileSync(path.join(dir, 'pnpm'), '#!/bin/sh\nexit 5\n');
      const r = run(ARGS);
      expect(r.stdout.trim()).toBe(ARGS.join(' '));
      expect(r.status, r.stderr).toBe(3);
      expect(r.stderr).toBe('');
    });

    // Any .exe does: this one answers --version like Node.js.
    it('starts a pnpm.exe', () => {
      fs.copyFileSync(process.execPath, path.join(dir, 'pnpm.exe'));
      const r = run(['--version']);
      expect(r.stdout.trim()).toBe(process.version);
      expect(r.status, r.stderr).toBe(0);
      expect(r.stderr).toBe('');
    });

    it('refuses an argument that cmd.exe would read in its own way', () => {
      const r = run(['run', 'build & calc']);
      expect(r.status).not.toBe(0);
      expect(r.stderr).toContain("'build & calc'");
    });
  });
});
