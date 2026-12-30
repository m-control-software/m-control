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
    // Packages of Angular that say which package managers they work with.
    if (file === 'pnpm-lock.yaml')
      return text.replace(
        /^( {2}'(?:@angular\/(?:build|cli)|@angular-devkit\/(?:architect|core|schematics)|@schematics\/angular)@[\d.]+':\n {4}resolution: .+\n {4}engines: \{.*), \w+: '>= 1\.13\.0'\}$/gm,
        '$1}'
      );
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
      '.github/workflows/mutation.yml',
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
    // Everything below the key, so that no other way to write a list slips by.
    // No name with a `*` either: pnpm 11 refuses it together with a version, and
    // then cannot switch to the pinned one.
    const exempt = settings.split(/^minimumReleaseAgeExclude:\n/m)[1] ?? '';
    for (const line of exempt.split(/^(?=\S)/m)[0].split('\n')) {
      expect(line).toMatch(/^( {2}- '[^'*]+@\d+\.\d+\.\d+'( #.*)?)?$/);
    }
  });

  // A closed list, because other settings can weaken the ones above, such as
  // `include` and `configDependencies`. A setting that is needed is added here.
  it('has no other setting, and no hook that could change one', () => {
    const known =
      /^(packages:|engineStrict: true|verifyDepsBeforeRun: false|minimumReleaseAge: 10080|minimumReleaseAgeExclude:|allowBuilds:|overrides:)$/;
    const topLevel = settings.split('\n').filter((line) => /^\S/.test(line));
    expect(topLevel.filter((line) => !known.test(line))).toEqual([]);
    expect(
      fs.readdirSync(REPO_ROOT).filter((name) => /pnpmfile/i.test(name))
    ).toEqual([]);
  });

  // An override replaces what a package asked for, so each one needs a reason in
  // pnpm-workspace.yaml and a line here. pnpm reads them from no other file.
  it('overrides only what is known to be vulnerable', () => {
    const overrides = settings.split(/^overrides:\n/m)[1] ?? '';
    const entries = overrides
      .split(/^(?=\S)/m)[0]
      .split('\n')
      .filter((line) => line.trim() !== '');
    expect(entries).toEqual([
      "  'skills>tar': '^8.0.2'",
      "  '@stryker-mutator/core>minimatch': '^11.0.8'",
      "  'typed-rest-client>qs': '^6.16.1'",
    ]);
  });

  // pnpm would bring the lockfile up to date before verify.mjs starts, and its
  // `install --frozen-lockfile` could never fail.
  it('installs nothing by itself when a script starts', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pnpm-run-'));
    try {
      fs.writeFileSync(
        path.join(dir, 'pnpm-workspace.yaml'),
        read('pnpm-workspace.yaml')
      );
      fs.writeFileSync(
        path.join(dir, 'package.json'),
        JSON.stringify({
          packageManager: pinned,
          scripts: { hello: 'node --version' },
          devDependencies: { globals: '13.24.0' },
        })
      );
      const r = spawnSync('pnpm hello', {
        cwd: dir,
        encoding: 'utf8',
        shell: true,
        // `pnpm test` turns the check off for what it starts; not here.
        env: Object.fromEntries(
          Object.entries(process.env).filter(
            ([key]) => !/^p?npm_config_/i.test(key)
          )
        ),
      });
      expect(r.status, r.stderr).toBe(0);
      expect(r.stdout).toContain(process.version);
      expect(fs.existsSync(path.join(dir, 'node_modules'))).toBe(false);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }, 60_000);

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
