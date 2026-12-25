import { spawn, spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

/**
 * scripts/install.mjs and the launchers it installs (ADR-0016), run for real:
 * from a small git repo with a stand-in for the mctl bundle, into a HOME of its
 * own. Nothing here touches the PATH; scripts/smoke-install.mjs does the same with
 * the real bundle and the real tools, after the build.
 */

const SCRIPTS = path.resolve(__dirname, '..', 'scripts');
const WINDOWS = process.platform === 'win32';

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

/** Loads a file only when it is about to end, as a tool that runs for long can. */
const demo = (text: string) => `
let input = '';
process.stdin.on('data', (chunk) => (input += chunk)).on('end', () =>
  setTimeout(() => {
    const late = require('./late.js');
    console.log(JSON.stringify([${JSON.stringify(text)}, late, input, process.argv.slice(2)]));
    process.exitCode = 5;
  }, Number(process.env.WAIT ?? 0)));
`;

let sandbox: string;
let repo: string;
let home: string;
let bin: string;
let env: NodeJS.ProcessEnv;

const inHome = (...parts: string[]) => path.join(home, '.m-control', ...parts);
const read = (file: string) => fs.readFileSync(file, 'utf-8');
const pointer = () => JSON.parse(read(inHome('app', 'current.json')));
const versions = () =>
  fs
    .readdirSync(inHome('app'), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

function write(file: string, content: string): void {
  const full = path.join(repo, file);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content);
}

function git(...args: string[]): string {
  const identity = ['-c', 'user.name=Test', '-c', 'user.email=test@localhost'];
  const r = spawnSync('git', [...identity, ...args], {
    cwd: repo,
    encoding: 'utf8',
  });
  expect(r.status, r.stderr).toBe(0);
  return r.stdout.trim();
}

/** Commits a new demo tool. Returns the name its version will have. */
function commit(text: string): string {
  write('tools/misc/demo/index.js', demo(text));
  git('add', '-A');
  git('commit', '-qm', text);
  return `1.2.3-${git('rev-parse', '--short=7', 'HEAD')}`;
}

function node(script: string, args: string[] = [], input = '') {
  const r = spawnSync(process.execPath, [script, ...args], {
    cwd: sandbox,
    encoding: 'utf8',
    env,
    input,
  });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
}

const install = (...args: string[]) =>
  node(path.join(repo, 'scripts', 'install.mjs'), args);
const mctl = (...args: string[]) => node(inHome('mctl.js'), args, 'in');

function installOk(): string {
  const r = install();
  expect(r.status, r.stdout + r.stderr).toBe(0);
  return r.stdout;
}

/** What the installed demo tool says: the text of its own version. */
function running(): string {
  const r = mctl('run', 'demo');
  expect(r.status, r.stderr).toBe(5);
  return JSON.parse(r.stdout)[0];
}

/** Every file below the home, with its content. */
function snapshot(): Record<string, string> {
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

beforeEach(() => {
  sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'install m-control-'));
  repo = path.join(sandbox, 'repo');
  home = path.join(sandbox, 'home');
  bin = path.join(sandbox, 'bin');
  fs.mkdirSync(home);
  env = {
    ...process.env,
    HOME: home,
    USERPROFILE: home,
    M_CONTROL_BIN_DIR: bin,
  };
  fs.cpSync(SCRIPTS, path.join(repo, 'scripts'), { recursive: true });
  write('.gitignore', 'dist/\n');
  write('package.json', '{ "name": "m-control", "version": "1.2.3" }');
  write('apps/mctl/dist/bundle/index.js', FAKE_MCTL);
  write('apps/mctl/dist/bundle/37.index.js', '// a second chunk');
  write('tools/misc/demo/late.js', `module.exports = 'late';`);
  write('tools/misc/demo/test/demo.test.ts', '// not installed');
  git('init', '-q');
});

afterEach(() => {
  fs.rmSync(sandbox, { recursive: true, force: true, maxRetries: 5 });
});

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
        'tools/misc/demo/index.js',
      ])
    );
    expect(files.filter((file) => file.includes('/test'))).toEqual([]);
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
    for (const r of [install('--check'), install()]) {
      expect(r.status).toBe(1);
      expect(r.stderr).toContain(file);
      expect(r.stderr).toContain('commit or stash');
    }
    expect(fs.readdirSync(home)).toEqual([]);
  });

  it('does not mind changes to what it does not install', () => {
    commit('one');
    write('docs/notes.md', 'draft');
    expect(install('--check').status).toBe(0);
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

  it('refuses an unknown argument', () => {
    commit('one');
    expect(install('--force').status).toBe(2);
    expect(fs.readdirSync(home)).toEqual([]);
  });
});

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

  it('installs a damaged version again, under another name', () => {
    const one = commit('one');
    installOk();
    fs.rmSync(inHome('app', one, 'tools', 'misc', 'demo', 'late.js'));
    expect(installOk()).toContain('damaged');
    expect(pointer()).toMatchObject({ current: `${one}-2`, previous: one });
    expect(running()).toBe('one');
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
        { env, stdio: 'ignore' }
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

describe('mctl rollback', { timeout: 60_000 }, () => {
  it('goes back, and a second time forward again', () => {
    const one = commit('one');
    installOk();
    const two = commit('two');
    installOk();

    const back = mctl('rollback');
    expect(back.status, back.stderr).toBe(0);
    expect(back.stdout).toContain(`from ${two} to ${one}`);
    expect(running()).toBe('one');
    expect(pointer()).toMatchObject({ current: one, previous: two });

    expect(mctl('rollback').status).toBe(0);
    expect(running()).toBe('two');
  });

  it('is followed by an update that drops the version it left', () => {
    const one = commit('one');
    installOk();
    commit('two');
    installOk();
    mctl('rollback');
    const three = commit('three');
    installOk();
    expect(pointer()).toMatchObject({ current: three, previous: one });
    expect(versions()).toEqual([one, three].sort());
  });

  it('says so when there is nothing to go back to', () => {
    const one = commit('one');
    installOk();
    const before = snapshot();
    const r = mctl('rollback');
    expect(r.status).toBe(1);
    expect(r.stderr).toContain(`${one} is the only version installed`);
    expect(r.stderr).toContain('check out the older commit');
    expect(snapshot()).toEqual(before);
  });

  it('works when the current version is broken', () => {
    commit('one');
    installOk();
    const two = commit('two');
    installOk();
    fs.rmSync(inHome('app', two, 'apps'), { recursive: true });
    const broken = mctl('--version');
    expect(broken.status).toBe(1);
    expect(broken.stderr).toContain(`version ${two} has no apps/mctl`);
    expect(mctl('rollback').status).toBe(0);
    expect(running()).toBe('one');
  });

  it('refuses a previous version that is not complete, and arguments', () => {
    const one = commit('one');
    installOk();
    const two = commit('two');
    installOk();
    expect(mctl('rollback', '--help').status).toBe(1);
    fs.rmSync(inHome('app', one, 'install.json'));
    const r = mctl('rollback');
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('not complete');
    expect(pointer().current).toBe(two);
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
