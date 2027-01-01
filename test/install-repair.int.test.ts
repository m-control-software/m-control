import { spawn } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { describe, expect, it } from 'vitest';
import {
  commit,
  env,
  inHome,
  install,
  installOk,
  mctl,
  pointer,
  repo,
  running,
  sandbox,
  useSandbox,
  versions,
  write,
} from './install-sandbox';

/** scripts/install.mjs after an install that was damaged, failed or killed (ADR-0016). */

useSandbox();

describe('an update', { timeout: 60_000 }, () => {
  it('completes a version that an interrupted install left half', () => {
    const one = commit('one');
    installOk();
    const two = commit('two');
    const left = inHome('app', two, 'tools', 'misc', 'left', 'manifest.json');
    fs.mkdirSync(path.dirname(left), { recursive: true });
    fs.writeFileSync(left, '{}');
    expect(running()).toBe('one');

    installOk();

    expect(running()).toBe('two');
    expect(fs.existsSync(left)).toBe(false);
    expect(pointer()).toMatchObject({ current: two, previous: one });
  });

  it('installs a damaged version again, and never goes back to it', () => {
    const one = commit('one');
    installOk();
    const two = commit('two');
    installOk();
    fs.writeFileSync(
      inHome('app', two, 'apps', 'mctl', 'dist', 'bundle', 'index.js'),
      'damaged'
    );

    expect(installOk()).toContain('damaged');

    expect(pointer()).toMatchObject({ current: `${two}-2`, previous: one });
    expect(running()).toBe('two');
    // Tools that were started before can still need its files.
    expect(versions()).toEqual([one, two, `${two}-2`].sort());
    expect(mctl('rollback').status).toBe(0);
    expect(running()).toBe('one');

    commit('three');
    installOk();
    expect(versions()).not.toContain(two);
  });

  it.each([
    ['is not JSON', '{'],
    ['is empty JSON', '{}'],
    ['is missing', undefined],
  ])('installs a version again whose install.json %s', (_what, content) => {
    const one = commit('one');
    installOk();
    const file = inHome('app', one, 'install.json');
    if (content === undefined) fs.rmSync(file);
    else fs.writeFileSync(file, content);
    // A tool can be running from it, so no file of it may be written again.
    const late = inHome('app', one, 'tools', 'misc', 'demo', 'late.js');
    const old = new Date('2020-01-01T00:00:00Z');
    fs.utimesSync(late, old, old);

    expect(installOk()).toMatch(/^WARN .*damaged/m);

    expect(pointer()).toEqual({ formatVersion: 1, current: `${one}-2` });
    expect(running()).toBe('one');
    expect(fs.statSync(late).mtimeMs).toBe(old.getTime());
  });

  // The trial of the hub refuses all three, so the version could not be installed again otherwise.
  it.each(['file too many', 'link too many', 'link in the place of a file'])(
    'installs a version again that has a %s in the bundle of its hub',
    (what) => {
      const one = commit('one');
      installOk();
      const bundle = inHome('app', one, 'apps', 'hub', 'dist', 'bundle');
      if (what === 'file too many')
        fs.writeFileSync(path.join(bundle, 'more.txt'), 'x');
      else if (what === 'link too many')
        fs.symlinkSync(inHome(), path.join(bundle, 'page'), 'junction');
      else {
        // The same content, so only the link itself is wrong.
        const file = path.join(bundle, 'index.js');
        fs.copyFileSync(file, path.join(sandbox, 'index.js'));
        fs.rmSync(file);
        try {
          fs.symlinkSync(path.join(sandbox, 'index.js'), file, 'file');
        } catch (err) {
          // Windows, for a user who may not.
          if ((err as NodeJS.ErrnoException).code === 'EPERM') return;
          throw err;
        }
      }

      expect(installOk()).toMatch(/^WARN .*damaged/m);

      expect(pointer().current).toBe(`${one}-2`);
      expect(installOk()).toContain(`Version ${one}-2 is already installed`);
    }
  );

  // What Finder and Explorer leave behind. The version works as it did.
  it('still goes back to a version with a file too many', () => {
    const one = commit('one');
    installOk();
    fs.writeFileSync(
      inHome('app', one, 'apps', 'hub', 'dist', 'bundle', '.DS_Store'),
      ''
    );
    const two = commit('two');
    expect(installOk()).not.toContain('damaged');
    expect(pointer()).toMatchObject({ current: two, previous: one });
    expect(mctl('rollback').status).toBe(0);
    expect(running()).toBe('one');
  });

  it('has no previous version when the only other one is damaged', () => {
    const one = commit('one');
    installOk();
    fs.rmSync(inHome('app', one, 'tools', 'misc', 'demo', 'late.js'));
    const two = commit('two');
    expect(installOk()).toContain(`WARN ${one} is damaged`);
    expect(pointer()).toEqual({ formatVersion: 1, current: two });
    expect(mctl('rollback').stderr).toContain('is the only version');
  });

  it('leaves nothing of a copy that fails', () => {
    const one = commit('one');
    installOk();
    const two = commit('two');
    // What a full disk does, after a few files.
    const full = path.join(sandbox, 'full-disk.js').replaceAll('\\', '/');
    fs.writeFileSync(
      full,
      `const fs = require('fs');
       if ((process.argv[1] ?? '').endsWith('install.mjs')) {
         const copy = fs.copyFileSync;
         let left = 3;
         fs.copyFileSync = (...args) => {
           if (left-- > 0) return copy(...args);
           throw Object.assign(new Error('ENOSPC: no space left'), { code: 'ENOSPC' });
         };
         require('module').syncBuiltinESMExports();
       }`
    );
    const { NODE_OPTIONS } = env;
    env.NODE_OPTIONS = `--require "${full}"`;

    const r = install();

    expect(r.status).toBe(1);
    expect(r.stderr).toContain('ENOSPC');
    expect(versions()).toEqual([one]);
    expect(running()).toBe('one');
    env.NODE_OPTIONS = NODE_OPTIONS;
    installOk();
    expect(pointer()).toMatchObject({ current: two, previous: one });
  });

  it('never leaves a half version current, whenever it is killed', async () => {
    commit('0');
    // Enough files that most of the kills land while they are copied.
    for (let i = 0; i < 150; i++) write(`tools/misc/many/${i}.js`, `${i}`);
    commit('0');
    installOk();
    const started = Date.now();
    commit('1');
    installOk();
    const full = Date.now() - started;

    for (let i = 2; i < 10; i++) {
      commit(String(i));
      const child = spawn(
        process.execPath,
        [path.join(repo, 'scripts', 'install.mjs')],
        // Its `git status` can outlive it. This one never locks the index, which
        // the next commit needs.
        { env: { ...env, GIT_OPTIONAL_LOCKS: '0' }, stdio: 'ignore' }
      );
      const closed = new Promise((resolve) => child.on('close', resolve));
      await new Promise((resolve) => setTimeout(resolve, (full * i) / 10));
      child.kill('SIGKILL');
      await closed;

      const { current } = pointer();
      const many = inHome('app', current, 'tools', 'misc', 'many');
      expect(fs.readdirSync(many)).toHaveLength(150);
      expect(['0', '1', ...Array(i + 1).keys()].map(String)).toContain(
        running()
      );
    }
    installOk();
    expect(running()).toBe('9');
    expect(versions()).toHaveLength(2);
  });
});
