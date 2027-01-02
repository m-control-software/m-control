import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { describe, expect, it } from 'vitest';
import {
  bin,
  commit,
  demo,
  duringBuild,
  env,
  git,
  home,
  inHome,
  install,
  installOk,
  mctl,
  node,
  pnpmCalls,
  pointer,
  read,
  repo,
  running,
  sandbox,
  snapshot,
  useSandbox,
  versions,
  WINDOWS,
  write,
} from './install-sandbox';

/**
 * scripts/install.mjs and the launchers it installs (ADR-0016): the first install, and
 * how an installed version is started. The rest is in the install-*.int.test.ts next to
 * this file. They are apart only to run at the same time: in one file, these tests took
 * two and a half minutes on Windows.
 */

useSandbox();

describe('an install', { timeout: 60_000 }, () => {
  it('puts a whole version next to the launchers, and creates the config', () => {
    const version = commit('one');
    installOk();

    expect(pointer()).toEqual({ formatVersion: 1, current: version });
    const files = fs
      .readdirSync(inHome('app', version), { recursive: true })
      .map((file) => String(file).replaceAll('\\', '/'));
    expect(files).toEqual(
      expect.arrayContaining([
        'install.json',
        'after-switch.js',
        'apps/mctl/dist/bundle/index.js',
        'apps/mctl/dist/bundle/37.index.js',
        'apps/hub/dist/bundle/index.js',
        'apps/hook/report.js',
        'tools/misc/demo/index.js',
      ])
    );
    expect(files.filter((file) => file.includes('/test'))).toEqual([]);
    expect(files).not.toContain('apps/hook/AGENTS.md');
    expect(fs.existsSync(inHome('config.json'))).toBe(true);
  });

  it('gives commands that pass on arguments, stdin and the exit code', () => {
    commit('one');
    installOk();
    for (const name of ['mctl', 'mm']) {
      const r = WINDOWS
        ? spawnSync('cmd.exe', ['/d', '/c', name, 'run', 'demo', 'a=b'], {
            cwd: inHome(),
            encoding: 'utf8',
            env,
            input: 'in',
          })
        : spawnSync(path.join(bin, name), ['run', 'demo', 'a b'], {
            encoding: 'utf8',
            env,
            input: 'in',
          });
      expect(r.status, r.stderr).toBe(5);
      expect(JSON.parse(r.stdout)).toEqual([
        'one',
        'late',
        'in',
        ['run', 'demo', WINDOWS ? 'a=b' : 'a b'],
      ]);
    }
  });

  it('replaces the single file that older installers left', () => {
    fs.mkdirSync(inHome());
    fs.writeFileSync(inHome('mctl.js'), '// the old bundle');
    fs.writeFileSync(inHome('config.template.json'), '{}');
    const personal = path.join(sandbox, 'personal');
    fs.writeFileSync(
      inHome('config.json'),
      JSON.stringify({
        configVersion: 1,
        tools: { demo: { token: 'fake-token', dir: repo } },
        paths: { toolsRoots: [path.join(repo, 'tools'), personal] },
      })
    );
    commit('one');

    const output = installOk();

    expect(running()).toBe('one');
    expect(output).toContain(path.join(repo, 'tools'));
    expect(output).not.toContain('fake-token');
    expect(output).toContain('WARN tools.demo.dir in the config');
    expect(JSON.parse(read(inHome('config.json')))).toEqual({
      configVersion: 1,
      tools: { demo: { token: 'fake-token', dir: repo } },
      paths: { toolsRoots: [personal] },
    });
    expect(fs.existsSync(inHome('config.template.json'))).toBe(false);
  });

  it('does nothing the second time', () => {
    commit('one');
    installOk();
    const before = snapshot();
    expect(installOk()).toContain('already installed');
    expect(snapshot()).toEqual(before);
  });

  it('does not depend on the checkout afterwards', () => {
    commit('one');
    installOk();
    write('tools/misc/demo/index.js', demo('edited by an agent'));
    expect(running()).toBe('one');
    fs.rmSync(repo, { recursive: true, force: true, maxRetries: 5 });
    expect(running()).toBe('one');
  });

  it.each([
    ['a changed file', 'tools/misc/demo/index.js'],
    ['a new file', 'packages/core/src/new.ts'],
  ])('refuses %s that is not committed, by name', (_what, file) => {
    commit('one');
    write(file, '// changed');
    const r = install();
    expect(r.status).toBe(1);
    expect(r.stderr).toContain(file);
    expect(r.stderr).toContain('commit or stash');
    expect(pnpmCalls()).toEqual([]);
    expect(fs.readdirSync(home)).toEqual([]);
  });

  it('does not mind changes to what it does not install', () => {
    commit('one');
    write('docs/notes.md', 'draft');
    installOk();
  });

  it('changes nothing when the config cannot be used', () => {
    commit('one');
    fs.mkdirSync(inHome());
    fs.writeFileSync(inHome('config.json'), '{ "token": "fake-token"');
    const before = snapshot();
    const r = install();
    expect(r.status).toBe(1);
    expect(r.stderr).toContain(inHome('config.json'));
    expect(r.stderr).not.toContain('fake-token');
    expect(snapshot()).toEqual(before);
  });

  it('builds what it installs, so an old build is never used', () => {
    commit('one');
    write('apps/mctl/dist/bundle/index.js', 'process.exit(8);');
    installOk();
    expect(pnpmCalls()).toEqual(['install --frozen-lockfile', 'build']);
    expect(running()).toBe('one');
  });

  it.each<[string, string[]]>([
    ['another commit', ['commit', '--allow-empty', '-qm', 'by an agent']],
    ['another branch', ['checkout', '-q', 'other']],
    ['a changed file', ['rm', '-q', 'tools/misc/demo/late.js']],
  ])('refuses a checkout that moved to %s during the build', (_what, args) => {
    commit('other');
    git('branch', 'other');
    const one = commit('one');
    installOk();
    const two = commit('two');
    const before = snapshot();
    duringBuild(...args);

    const r = install();

    expect(r.status).toBe(1);
    expect(r.stderr).toContain(`The checkout changed while ${two} was built`);
    expect(r.stderr).toContain('Run the installer again');
    expect(snapshot()).toEqual(before);
    expect(pointer().current).toBe(one);
    expect(versions()).toEqual([one]);
  });

  // Without a shell, Windows finds no stand-in for git.exe.
  it.skipIf(WINDOWS)('refuses one that moves during the copy', () => {
    const one = commit('one');
    installOk();
    commit('two');
    const before = snapshot();
    const real = spawnSync('sh', ['-c', 'command -v git'], {
      encoding: 'utf8',
    }).stdout.trim();
    // The commit is read at the start, after the build and after the copy.
    fs.writeFileSync(
      path.join(sandbox, 'pnpm', 'git'),
      `#!/bin/sh
if [ "$1" = rev-parse ]; then
  echo x >> '${sandbox}/asked'
  if [ "$(wc -l < '${sandbox}/asked')" -eq 3 ]; then
    '${real}' -c user.name=T -c user.email=t@localhost commit -q --allow-empty -m x
  fi
fi
exec '${real}' "$@"
`,
      { mode: 0o755 }
    );

    const r = install();

    expect(r.status).toBe(1);
    expect(r.stderr).toContain('The checkout changed while');
    expect(snapshot()).toEqual(before);
    expect(versions()).toEqual([one]);
  });

  it('refuses an unknown argument', () => {
    commit('one');
    expect(install('--force').status).toBe(2);
    expect(fs.readdirSync(home)).toEqual([]);
  });
});

describe('app/launch.js', { timeout: 60_000 }, () => {
  const launch = (...args: string[]) =>
    node(inHome('app', 'launch.js'), args, 'in');

  it('runs a file of the current version, with its arguments and stdin', () => {
    commit('one');
    installOk();
    commit('two');
    installOk();
    const r = launch('tools/misc/demo/index.js', '--x', 'y z');
    expect(r.status, r.stderr).toBe(5);
    expect(JSON.parse(r.stdout)).toEqual(['two', 'late', 'in', ['--x', 'y z']]);
  });

  it('says what is missing, and what to do', () => {
    const one = commit('one');
    installOk();
    const noFile = launch('tools/gone.js');
    expect(noFile.status).toBe(1);
    expect(noFile.stderr).toContain(`version ${one} has no tools/gone.js`);

    fs.rmSync(inHome('app', 'current.json'));
    for (const r of [mctl('list'), mctl('rollback')]) {
      expect(r.status).toBe(1);
      expect(r.stderr).toContain('Run the installer again');
    }
  });
});

describe('app/launch.js --hook', { timeout: 60_000 }, () => {
  const hook = (file = 'tools/misc/demo/index.js') =>
    node(inHome('app', 'launch.js'), ['--hook', file, 'x'], 'in');
  const silent = { status: 0, stdout: '', stderr: '' };

  it('runs a file like without it', () => {
    commit('one');
    installOk();
    const r = hook();
    expect(r.status).toBe(5);
    expect(JSON.parse(r.stdout)).toEqual(['one', 'late', 'in', ['x']]);
  });

  it('says nothing and exits with 0 when there is nothing to run', () => {
    const one = commit('one');
    installOk();
    expect(hook('tools/gone.js')).toEqual(silent);
    fs.writeFileSync(
      inHome('app', one, 'tools', 'misc', 'demo', 'index.js'),
      'this is no code'
    );
    expect(hook()).toEqual(silent);
    fs.rmSync(inHome('app', one), { recursive: true });
    expect(hook()).toEqual(silent);
    const file = inHome('app', 'current.json');
    fs.writeFileSync(file, '{');
    expect(hook()).toEqual(silent);
    fs.rmSync(file);
    expect(hook()).toEqual(silent);
  });

  it('gives up fast on a pointer that it may not read', () => {
    commit('one');
    installOk();
    // Every read fails, as with a file that Windows keeps busy.
    const busy = path.join(sandbox, 'busy.js').replaceAll('\\', '/');
    const waits = path.join(sandbox, 'waits');
    fs.writeFileSync(
      busy,
      `const fs = require('fs'), read = fs.readFileSync;
       fs.readFileSync = (file, ...args) => {
         if (!String(file).endsWith('current.json')) return read(file, ...args);
         throw Object.assign(new Error('busy'), { code: 'EPERM' });
       };
       Atomics.wait = (array, index, value, ms) =>
         fs.appendFileSync(${JSON.stringify(waits)}, ms + ' ');`
    );
    env.NODE_OPTIONS = `--require "${busy}"`;
    expect(hook()).toEqual(silent);
    // What it waits in all, in ms. An `mctl` tries for two seconds.
    const all = read(waits).trim().split(' ').map(Number);
    expect(all.reduce((sum, ms) => sum + ms)).toBeLessThan(100);
  });
});

describe('the Chrome extension', { timeout: 60_000 }, () => {
  it('is refreshed by an install and by a rollback, once it is in use', () => {
    const one = commit('one');
    expect(installOk()).not.toContain('Chrome');
    fs.mkdirSync(inHome('chrome-bridge', 'extension'), { recursive: true });
    const two = commit('two');
    expect(installOk()).toContain('Click its Reload button');
    expect(mctl('rollback').stdout).toContain('Click its Reload button');
    expect(read(inHome('refreshed'))).toBe(`${two}\n${one}\n`);
  });
});
