import { spawn } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { describe, expect, it } from 'vitest';
import {
  bin,
  commit,
  env,
  inHome,
  install,
  installOk,
  mctl,
  pnpmCalls,
  pointer,
  read,
  repo,
  running,
  sandbox,
  SCRIPTS,
  shortenTrial,
  snapshot,
  useSandbox,
  versions,
  WINDOWS,
  write,
} from './install-sandbox';

/**
 * scripts/install.mjs over an older version, and two of them at the same time
 * (ADR-0016). What is damaged or half done is in install-repair.int.test.ts.
 */

useSandbox();

describe('an update', { timeout: 60_000 }, () => {
  it('keeps the version before it, and removes older ones', () => {
    const one = commit('one');
    installOk();
    const two = commit('two');
    installOk();
    expect(running()).toBe('two');
    expect(pointer()).toMatchObject({ current: two, previous: one });
    expect(versions()).toEqual([one, two].sort());

    const three = commit('three');
    installOk();
    expect(pointer()).toMatchObject({ current: three, previous: two });
    expect(versions()).toEqual([two, three].sort());
  });

  it('lets a tool of the old version finish', async () => {
    commit('one');
    installOk();
    const tool = spawn(process.execPath, [inHome('mctl.js'), 'run', 'demo'], {
      env: { ...env, WAIT: '4000' },
    });
    let output = '';
    tool.stdout.on('data', (chunk) => (output += chunk));
    tool.stdin.end();
    const closed = new Promise((resolve) => tool.on('close', resolve));
    await new Promise((resolve) => setTimeout(resolve, 500));

    commit('two');
    installOk();

    expect(running()).toBe('two');
    expect(output).toBe('');
    expect(await closed).toBe(5);
    expect(JSON.parse(output).slice(0, 2)).toEqual(['one', 'late']);
  });

  it('does not write a launcher that stays the same', () => {
    // cmd.exe reads a .cmd again after each command in it.
    commit('one');
    installOk();
    const files = [inHome('mctl.js'), inHome('app', 'launch.js')].concat(
      WINDOWS ? [inHome('mctl.cmd')] : [path.join(bin, 'mctl')]
    );
    const old = new Date('2020-01-01T00:00:00Z');
    for (const file of files) fs.utimesSync(file, old, old);
    commit('two');
    installOk();
    for (const file of files)
      expect(fs.statSync(file).mtimeMs).toBe(old.getTime());
  });

  it('is not switched to when it does not start', () => {
    const one = commit('one');
    installOk();
    write('tools/misc/broken/index.js', '');
    commit('two');
    const r = install();
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('does not start');
    expect(pointer().current).toBe(one);
    expect(running()).toBe('one');
  });

  it('is not switched to when its hub fails, lies or never answers', () => {
    const one = commit('one');
    installOk();
    const before = pointer();
    for (const [what, hub, message] of [
      ['fails', `throw new Error('it has no legs');`, 'it has no legs'],
      [
        'fails after its version',
        `console.log('hub ' + require('../../../../install.json').version);
         process.exit(1);`,
        'exit code 1',
      ],
      ['is another one', `console.log('hub 0.0.1-abc');`, 'hub 0.0.1-abc'],
      ['never ends', 'setInterval(() => {}, 1000);', 'gave no answer within'],
    ]) {
      write('apps/hub/src/index.js', hub);
      const two = commit(what);
      if (what === 'never ends') shortenTrial('--check');
      const r = install();
      expect(r.status, what).toBe(1);
      expect(r.stderr, what).toContain(`The hub of version ${two}`);
      expect(r.stderr, what).toContain(message);
      expect(r.stderr, what).toContain('stays as it was');
      expect(r.stderr.includes('It said nothing'), what).toBe(
        what === 'never ends'
      );
      expect(pointer(), what).toEqual(before);
    }
    expect(running()).toBe('one');
    expect(pointer().current).toBe(one);
  });

  it('stays when its hub does not start after the switch, and undoes nothing', () => {
    // What the hub says about its store is in hub-store.int.test.ts. This is the way to the user.
    const one = commit('one');
    installOk();
    const mctlFile = path.join(repo, 'apps/mctl/src/index.js');
    write(
      'apps/mctl/src/index.js',
      `${read(mctlFile)}
       if (command === 'hub') { console.error('cannot change its store'); process.exit(1); }`
    );
    const two = commit('two');
    const r = install();
    expect(r.status).toBe(0);
    expect(r.stderr).toContain('cannot change its store');
    expect(r.stderr).toContain('Try it again: mctl hub start');
    expect(r.stderr).toContain('Or go back:   mctl rollback');
    expect(pointer()).toMatchObject({ current: two, previous: one });
  });

  it('is not switched to when its mctl never answers', () => {
    const one = commit('one');
    installOk();
    write('apps/mctl/src/index.js', 'setInterval(() => {}, 1000);');
    const two = commit('two');
    shortenTrial('--version');
    const r = install();
    expect(r.status).toBe(1);
    expect(r.stderr).toContain(`mctl of version ${two} gave no answer within`);
    expect(r.stderr).toContain('Run the installer again');
    expect(pointer().current).toBe(one);
    expect(running()).toBe('one');
  });

  it('puts the old launchers back when the new ones do not work', () => {
    fs.mkdirSync(inHome());
    fs.writeFileSync(inHome('mctl.js'), '// the old bundle');
    const launcher = read(path.join(repo, 'scripts', 'launcher', 'mctl.js'));
    write('scripts/launcher/mctl.js', 'process.exit(9);');
    commit('broken');
    expect(install().status).toBe(1);
    expect(read(inHome('mctl.js'))).toBe('// the old bundle');
    expect(fs.existsSync(inHome('app', 'current.json'))).toBe(false);

    write('scripts/launcher/mctl.js', launcher);
    const one = commit('one');
    installOk();
    write('scripts/launcher/mctl.js', 'process.exit(9);');
    commit('two');
    expect(install().status).toBe(1);
    expect(running()).toBe('one');
    expect(pointer()).toEqual({ formatVersion: 1, current: one });
  });

  it.runIf(WINDOWS)('leaves an old version that is in use for later', () => {
    const one = commit('one');
    installOk();
    commit('two');
    installOk();
    // Windows does not let go of the folder that a process stands in.
    const holder = spawn(process.execPath, ['-e', 'setInterval(() => {}, 9)'], {
      cwd: inHome('app', one),
    });
    try {
      commit('three');
      expect(installOk()).toContain(`WARN ${one} is in use`);
      expect(running()).toBe('three');
      expect(versions()).toContain(one);
      expect(
        fs.existsSync(inHome('app', one, 'tools', 'misc', 'demo', 'late.js'))
      ).toBe(true);
    } finally {
      holder.kill();
    }
  });
});

describe('while another install runs', { timeout: 60_000 }, () => {
  let running1: ReturnType<typeof spawn>;
  let closed: Promise<unknown>;
  const flag = (name: string) => path.join(sandbox, 'pnpm', name);

  /** Starts an install, and returns when it is in the middle of its build. */
  async function startInstall(): Promise<void> {
    fs.writeFileSync(
      flag('during-build.js'),
      `const fs = require('fs');
       fs.writeFileSync(${JSON.stringify(flag('waits'))}, String(process.pid));
       const timer = setInterval(() => {
         if (fs.existsSync(${JSON.stringify(flag('go'))})) clearInterval(timer);
       }, 20);`
    );
    running1 = spawn(
      process.execPath,
      [path.join(repo, 'scripts', 'install.mjs')],
      { env, stdio: 'ignore' }
    );
    closed = new Promise((resolve) => running1.on('close', resolve));
    while (!fs.existsSync(flag('waits')) || read(flag('waits')) === '')
      await new Promise((resolve) => setTimeout(resolve, 20));
    fs.rmSync(flag('during-build.js'));
  }

  /** Lets the build go on, and returns when its process has ended. */
  async function endBuild(): Promise<void> {
    const pid = Number(read(flag('waits')));
    fs.writeFileSync(flag('go'), '');
    for (;;) {
      try {
        process.kill(pid, 0);
      } catch {
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
  }

  it('a second one and a rollback stop, and change nothing', async () => {
    const one = commit('one');
    installOk();
    commit('two');
    installOk();
    const three = commit('three');
    await startInstall();
    const before = snapshot();
    const calls = pnpmCalls().length;

    const second = install();
    const rollback = mctl('rollback');

    for (const r of [second, rollback]) {
      expect(r.status).toBe(1);
      expect(r.stderr).toContain('Another install is running');
    }
    expect(pnpmCalls()).toHaveLength(calls);
    expect(snapshot()).toEqual(before);
    expect(running()).toBe('two');

    await endBuild();
    expect(await closed).toBe(0);
    expect(pointer().current).toBe(three);
    expect(versions()).not.toContain(one);
    // The lock is gone with the process.
    expect(mctl('rollback').status).toBe(0);
  });

  it('that is killed, the next one does not have to wait', async () => {
    commit('one');
    await startInstall();
    running1.kill('SIGKILL');
    await closed;
    installOk();
    expect(running()).toBe('one');
    // The build was left behind. Windows does not delete the folder it runs in.
    await endBuild();
  });
});

describe('the lock on a system that needs a file for it', () => {
  // macOS, tried on Linux: Windows has no such socket files.
  const take = (then: string) =>
    spawn(process.execPath, [
      '-e',
      `require(${JSON.stringify(path.join(SCRIPTS, 'launcher', 'launch.js'))})
         .takeLock(${JSON.stringify(sandbox)}, 'darwin')
         .then((taken) => { console.log(taken); ${then} });`,
    ]);
  const answer = (child: ReturnType<typeof take>) =>
    new Promise<string>((resolve) =>
      child.stdout.once('data', (chunk) => resolve(String(chunk).trim()))
    );

  it.skipIf(WINDOWS)(
    'is held by one, and not by one that was killed',
    async () => {
      const first = take('setInterval(() => {}, 1000);');
      expect(await answer(first)).toBe('true');
      expect(await answer(take(''))).toBe('false');
      const closed = new Promise((resolve) => first.on('close', resolve));
      first.kill('SIGKILL');
      await closed;
      expect(await answer(take(''))).toBe('true');
    }
  );
});
