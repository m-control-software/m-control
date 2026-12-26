import { spawn, spawnSync } from 'child_process';
import { once } from 'events';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createVitest } from 'vitest/node';

/**
 * `pnpm mutation` runs tests and mutants that write a config into the home folder,
 * where the real one holds tokens. These checks keep it away from there. Stryker
 * itself runs in .github/workflows/mutation.yml, not here.
 */

const REPO_ROOT = path.resolve(__dirname, '..');
const CONFIG = path.join(REPO_ROOT, 'vitest.mutation.config.ts');
const posix = (file: string) => file.replace(/\\/g, '/');
const read = (rel: string) =>
  fs.readFileSync(path.join(REPO_ROOT, rel), 'utf-8');

let dir: string;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mutation-test-'));
});

afterEach(() => {
  vi.unstubAllEnvs();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('scripts/mutation.mjs', () => {
  /** What stands in for the real home folder, for the temp folder, and a repo. */
  let real: string;
  let temp: string;
  let script: string;
  let env: NodeJS.ProcessEnv;
  const MARKER = '{"tools":{"x":{"token":"marker"}}}';

  beforeEach(() => {
    real = path.join(dir, 'real');
    temp = path.join(dir, 'temp');
    fs.mkdirSync(path.join(real, '.m-control'), { recursive: true });
    fs.writeFileSync(path.join(real, '.m-control', 'config.json'), MARKER);
    fs.mkdirSync(temp);
    script = path.join(dir, 'repo', 'scripts', 'mutation.mjs');
    fs.mkdirSync(path.dirname(script), { recursive: true });
    fs.copyFileSync(path.join(REPO_ROOT, 'scripts', 'mutation.mjs'), script);
    env = {
      ...process.env,
      HOME: real,
      USERPROFILE: real,
      TMPDIR: temp,
      TEMP: temp,
      TMP: temp,
    };
  });

  /** Puts code where the script looks for Stryker. */
  function fakeStryker(code: string) {
    const bin = path.join(
      dir,
      'repo/node_modules/@stryker-mutator/core/bin/stryker.js'
    );
    fs.mkdirSync(path.dirname(bin), { recursive: true });
    fs.writeFileSync(
      bin,
      `const fs = require('fs'), os = require('os'), path = require('path');
       const config = path.join(os.homedir(), '.m-control', 'config.json');
       ${code}`
    );
  }

  function expectNothingLeft() {
    expect(fs.readdirSync(temp)).toEqual([]);
    expect(fs.readdirSync(real)).toEqual(['.m-control']);
    expect(fs.readdirSync(path.join(real, '.m-control'))).toEqual([
      'config.json',
    ]);
    expect(
      fs.readFileSync(path.join(real, '.m-control', 'config.json'), 'utf-8')
    ).toBe(MARKER);
  }

  it.each([0, 1])('gives Stryker an empty home, and exits with its %i', (n) => {
    fakeStryker(`
      const { HOME, USERPROFILE, M_CONTROL_MUTATION_HOME } = process.env;
      console.log(JSON.stringify({
        args: process.argv.slice(2),
        homes: [os.homedir(), HOME, USERPROFILE, M_CONTROL_MUTATION_HOME],
        found: fs.readdirSync(os.homedir()),
      }));
      fs.mkdirSync(path.dirname(config));
      fs.writeFileSync(config, 'from a mutant');
      process.exitCode = ${n};`);
    const r = spawnSync(process.execPath, [script], { env, encoding: 'utf8' });
    expect(r.status, r.stderr).toBe(n);
    const { args, homes, found } = JSON.parse(r.stdout);
    expect(args).toEqual(['run']);
    expect(new Set(homes).size).toBe(1);
    expect(path.dirname(homes[0])).toBe(temp);
    expect(found).toEqual([]);
    expectNothingLeft();
  });

  it('fails and leaves nothing behind when Stryker is not installed', () => {
    const r = spawnSync(process.execPath, [script], { env, encoding: 'utf8' });
    expect(r.status).toBe(1);
    expectNothingLeft();
  });

  it('refuses an argument', () => {
    const r = spawnSync(process.execPath, [script, '--force'], {
      env,
      encoding: 'utf8',
    });
    expect(r.status).toBe(2);
    expect(r.stderr).toContain("unknown argument '--force'");
    expectNothingLeft();
  });

  // Windows has no signals that another process can catch.
  it.skipIf(process.platform === 'win32').each([
    // Ctrl+C goes to every process of the terminal, so to the whole group.
    ['SIGINT', 'group', 130],
    ['SIGTERM', 'script', 143],
  ] as const)('%s to the %s: waits for Stryker', async (signal, to, code) => {
    fakeStryker(`
      let count = 0;
      process.on('${signal}', () => {
        count++;
        // Still busy when the script gets the signal, like the real one.
        setTimeout(() => {
          fs.mkdirSync(path.dirname(config));
          fs.writeFileSync(config, 'from a mutant');
          console.log('signals: ' + count);
          process.exit(${code});
        }, 200);
      });
      setInterval(() => {}, 1000);
      console.log('ready');`);
    const child = spawn(process.execPath, [script], {
      env,
      detached: true,
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    let output = '';
    child.stdout.on('data', (data) => {
      output += data;
      if (String(data).includes('ready')) {
        process.kill(to === 'group' ? -child.pid! : child.pid!, signal);
      }
    });
    const [status] = await once(child, 'close');
    expect(status).toBe(code);
    expect(output).toContain('signals: 1');
    expectNothingLeft();
  });
});

describe('vitest.mutation.config.ts', () => {
  const load = () =>
    createVitest('test', { root: REPO_ROOT, config: CONFIG, watch: false });

  it.each([
    ['nothing says that the home is a throwaway one', undefined],
    ['it is not the home of this process', path.join(os.tmpdir(), 'other')],
  ])('refuses to run when %s', async (_when, home) => {
    vi.stubEnv('M_CONTROL_MUTATION_HOME', home);
    await expect(load()).rejects.toThrow('Use `pnpm mutation`');
  });

  it('runs the unit tests of core, with their guard and sources', async () => {
    vi.stubEnv('HOME', dir);
    vi.stubEnv('USERPROFILE', dir);
    vi.stubEnv('M_CONTROL_MUTATION_HOME', dir);
    const vitest = await load();
    try {
      const [project, ...others] = vitest.projects;
      expect(others).toEqual([]);
      const relative = (file: string) => posix(path.relative(REPO_ROOT, file));
      const { testFiles } = await project.globTestFiles();
      expect(testFiles.map(relative).sort()).toEqual([
        'packages/core/test/config.test.ts',
        'packages/core/test/discovery.test.ts',
        'packages/core/test/repo-manifests.test.ts',
        'packages/core/test/tools-roots.test.ts',
      ]);
      expect(project.config.setupFiles.map(relative)).toEqual([
        'test-support/unit-guard.ts',
      ]);
      const core = project.vite.config.resolve.alias.find(
        ({ find }) => find === '@m-control/core'
      );
      expect(relative(core!.replacement)).toBe('packages/core/src/index.ts');
    } finally {
      await vitest.close();
    }
  }, 60_000);
});

describe('what a killed run leaves behind', () => {
  // `pnpm lint`, the boundaries, ruff and the docs tests skip what git ignores.
  it.each(['.stryker-tmp/sandbox-x/README.md', 'reports/mutation/x.html'])(
    'is ignored by git: %s',
    (file) => {
      const r = spawnSync('git', ['check-ignore', '-q', file], {
        cwd: REPO_ROOT,
      });
      expect(r.status).toBe(0);
    }
  );
});

describe('.github/workflows/mutation.yml', () => {
  const workflow = read('.github/workflows/mutation.yml');

  /** The setup steps up to Node.js, without comments. */
  const setup = (text: string) =>
    /- name: Checkout\n[\s\S]+?cache: 'pnpm'\n/
      .exec(text)?.[0]
      .replace(/^\s*(#.*)?\n/gm, '');

  it('sets up the same toolchain as CI', () => {
    expect(setup(workflow)).toBeDefined();
    expect(setup(workflow)).toBe(setup(read('.github/workflows/ci.yml')));
  });

  // A moved file would switch the check off without a word.
  it('starts for files that exist', () => {
    const paths = [...workflow.matchAll(/^ {6}- (\S+)$/gm)].map((m) => m[1]);
    expect(paths).toContain('packages/core/**');
    for (const p of paths) {
      const file = path.join(REPO_ROOT, p.replace(/\/\*\*$/, ''));
      expect(fs.existsSync(file), p).toBe(true);
    }
  });
});
