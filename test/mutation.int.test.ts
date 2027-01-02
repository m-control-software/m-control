import { spawn, spawnSync } from 'child_process';
import { once } from 'events';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { pathToFileURL } from 'url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createVitest } from 'vitest/node';

/**
 * `pnpm mutation` runs tests and mutants that write a config into the home folder,
 * where the real one holds tokens. These checks keep it away from there. Stryker
 * itself runs in .github/workflows/mutation.yml, not here.
 *
 * It runs once for each part of the code, with a score, a config and a report for each.
 */

const REPO_ROOT = path.resolve(__dirname, '..');
const RUNS = [
  {
    part: 'core',
    stryker: 'stryker.config.mjs',
    vitest: 'vitest.mutation.config.mts',
  },
  {
    part: 'agents',
    stryker: 'stryker.agents.config.mjs',
    vitest: 'vitest.mutation.agents.config.mts',
  },
  {
    part: 'agents-claude',
    stryker: 'stryker.agents-claude.config.mjs',
    vitest: 'vitest.mutation.agents.config.mts',
  },
];
/** Two of them run the same tests. */
const VITESTS = [...new Set(RUNS.map(({ vitest }) => vitest))];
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

  /** The config of each start of Stryker, in order. */
  const configs = RUNS.map((run) => run.stryker);

  it('starts Stryker once for each config, all in one home that was empty', () => {
    fakeStryker(`
      const { HOME, USERPROFILE, M_CONTROL_MUTATION_HOME } = process.env;
      console.log(JSON.stringify({
        args: process.argv.slice(2),
        homes: [os.homedir(), HOME, USERPROFILE, M_CONTROL_MUTATION_HOME],
        found: fs.readdirSync(os.homedir()),
      }));
      fs.mkdirSync(path.dirname(config), { recursive: true });
      fs.writeFileSync(config, 'from a mutant');`);
    const r = spawnSync(process.execPath, [script], { env, encoding: 'utf8' });
    expect(r.status, r.stderr).toBe(0);
    const starts = r.stdout
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line));
    expect(starts.map((s) => s.args)).toEqual(configs.map((c) => ['run', c]));
    const homes = starts.flatMap((s) => s.homes);
    expect(new Set(homes).size).toBe(1);
    expect(path.dirname(homes[0])).toBe(temp);
    expect(starts[0].found).toEqual([]);
    expectNothingLeft();
  });

  it.each(configs)('stops at %s when that fails, with its exit code', (one) => {
    fakeStryker(`
      const given = process.argv[3];
      console.log(given);
      process.exitCode = given === '${one}' ? 7 : 0;`);
    const r = spawnSync(process.execPath, [script], { env, encoding: 'utf8' });
    expect(r.status, r.stderr).toBe(7);
    expect(r.stdout.trim().split('\n')).toEqual(
      configs.slice(0, configs.indexOf(one) + 1)
    );
    expectNothingLeft();
  });

  it('fails and leaves nothing behind when Stryker is not installed', () => {
    const r = spawnSync(process.execPath, [script], { env, encoding: 'utf8' });
    expect(r.status).toBe(1);
    expectNothingLeft();
  });

  // Such as a file that is still open on Windows. Simulated, so that it runs on
  // every system.
  it('names the folder that it cannot remove, and keeps the exit code', () => {
    fakeStryker('process.exitCode = 3;');
    const preload = path.join(dir, 'locked.cjs');
    fs.writeFileSync(
      preload,
      `require('fs').rmSync = () => { throw new Error('EBUSY: locked'); };
       require('module').syncBuiltinESMExports();`
    );
    const r = spawnSync(process.execPath, ['--require', preload, script], {
      env,
      encoding: 'utf8',
    });
    const [left] = fs.readdirSync(temp);
    expect(r.status, r.stderr).toBe(3);
    expect(r.stderr.trim()).toBe(
      `mutation: cannot remove ${path.join(temp, left)} (EBUSY: locked). Delete it yourself.`
    );
  });

  it.each(RUNS)('starts only $stryker with --only=$part', (run) => {
    fakeStryker('console.log(process.argv[3]);');
    const r = spawnSync(process.execPath, [script, `--only=${run.part}`], {
      env,
      encoding: 'utf8',
    });
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout.trim()).toBe(run.stryker);
    expectNothingLeft();
  });

  it.each([
    [['--force'], '--force'],
    [['--only=hub'], '--only=hub'],
    [['--only=core', '--only=agents'], '--only=agents'],
    [['--only=toString'], '--only=toString'],
  ])('refuses %j', (args, wrong) => {
    const r = spawnSync(process.execPath, [script, ...args], {
      env,
      encoding: 'utf8',
    });
    expect(r.status).toBe(2);
    expect(r.stderr).toContain(`unknown argument '${wrong}'`);
    expect(r.stderr).toContain(
      '--only=core or --only=agents or --only=agents-claude'
    );
    expectNothingLeft();
  });

  /**
   * The script that a test has started, in a group of its own with the Stryker that it starts. undefined
   * as soon as all of it has ended: the system can give the number to somebody else then.
   */
  let group: number | undefined;
  afterEach(() => {
    if (group === undefined) return;
    try {
      // A test that failed, or ran into its time limit, has sent no signal, and Stryker waits for one.
      process.kill(-group, 'SIGKILL');
    } catch (err) {
      // Nobody is left in it.
      if ((err as NodeJS.ErrnoException).code !== 'ESRCH') throw err;
    } finally {
      group = undefined;
    }
  });

  // Windows has no signals that another process can catch.
  it.skipIf(process.platform === 'win32').each([
    // Ctrl+C goes to every process of the terminal, so to the whole group.
    ['SIGINT', 'group', 130],
    ['SIGTERM', 'script', 143],
    // Stryker can also have finished its work when the signal comes.
    ['SIGINT', 'group', 0],
    ['SIGTERM', 'script', 0],
  ] as const)(
    '%s to the %s: waits for Stryker, which ends with %i, and starts no next one',
    async (signal, to, code) => {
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
      // Not for ever: when the whole run of the tests is killed, nobody else ends this.
      setTimeout(() => process.exit(9), 60_000);
      console.log('ready');`);
      const child = spawn(process.execPath, [script], {
        env,
        detached: true,
        stdio: ['ignore', 'pipe', 'inherit'],
      });
      group = child.pid;
      child.once('close', () => {
        // The one of an earlier test can close while the next one runs.
        if (group === child.pid) group = undefined;
      });
      let output = '';
      child.stdout.on('data', (data) => {
        output += data;
        if (String(data).includes('ready')) {
          process.kill(to === 'group' ? -child.pid! : child.pid!, signal);
        }
      });
      const [status] = await once(child, 'close');
      // Not all was run, so it is no success.
      expect(status).toBe(code || (signal === 'SIGINT' ? 130 : 143));
      expect(output).toContain('signals: 1');
      expect(output.match(/ready/g)).toHaveLength(1);
      expectNothingLeft();
    }
  );
});

describe.each(VITESTS)('%s', (file) => {
  const load = () =>
    createVitest('test', {
      root: REPO_ROOT,
      config: path.join(REPO_ROOT, file),
      watch: false,
    });

  it.each([
    ['nothing says that the home is a throwaway one', undefined],
    ['it is not the home of this process', path.join(os.tmpdir(), 'other')],
  ])('refuses to run when %s', async (_when, home) => {
    vi.stubEnv('M_CONTROL_MUTATION_HOME', home);
    await expect(load()).rejects.toThrow('Use `pnpm mutation`');
  });

  it('runs the unit tests of its package, with their guard and sources', async () => {
    vi.stubEnv('HOME', dir);
    vi.stubEnv('USERPROFILE', dir);
    vi.stubEnv('M_CONTROL_MUTATION_HOME', dir);
    const vitest = await load();
    try {
      const [project, ...others] = vitest.projects;
      expect(others).toEqual([]);
      const relative = (file: string) => posix(path.relative(REPO_ROOT, file));
      const { testFiles } = await project.globTestFiles();
      expect(testFiles.map(relative).sort()).toEqual(TESTS[file]);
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

/** The unit tests in packages/agents/test but two, which would take seconds for each mutant. */
const TESTS: Record<string, string[]> = {
  'vitest.mutation.config.mts': [
    'packages/core/test/config.test.ts',
    'packages/core/test/discovery.test.ts',
    'packages/core/test/repo-manifests.test.ts',
    'packages/core/test/tools-roots.test.ts',
  ],
  'vitest.mutation.agents.config.mts': fs
    .readdirSync(path.join(REPO_ROOT, 'packages/agents/test'))
    .filter((name) => /(?<!\.int)\.test\.ts$/.test(name))
    .filter(
      (name) => !/^(model|claude-recorded(-hooks)?)\.test\.ts$/.test(name)
    )
    .map((name) => `packages/agents/test/${name}`)
    .sort(),
};

describe('the configs of Stryker', () => {
  const load = async (run: (typeof RUNS)[number]) =>
    (await import(pathToFileURL(path.join(REPO_ROOT, run.stryker)).href))
      .default;

  it.each(RUNS)(
    '$stryker runs with $vitest and has a threshold',
    async (run) => {
      const config = await load(run);
      expect(config.vitest.configFile).toBe(run.vitest);
      expect(config.thresholds.break).toBeGreaterThan(70);
    }
  );

  it('copy the same files, so that the check below is for all', async () => {
    const [core, ...others] = await Promise.all(RUNS.map(load));
    for (const { ignorePatterns } of others)
      expect(ignorePatterns).toEqual(core.ignorePatterns);
  });

  it('change every file of agents in one of the two, with one threshold', async () => {
    const [, ...both] = await Promise.all(RUNS.map(load));
    const source = 'packages/agents/src';
    const files = fs
      .readdirSync(path.join(REPO_ROOT, source))
      .filter((name) => name.endsWith('.ts') && name !== 'index.ts')
      .map((name) => `${source}/${name}`);
    const isIn = (patterns: string[], file: string) =>
      patterns.some((p) => !p.startsWith('!') && path.matchesGlob(file, p)) &&
      !patterns.some(
        (p) => p.startsWith('!') && path.matchesGlob(file, p.slice(1))
      );
    for (const file of files)
      expect(
        both.filter(({ mutate }) => isIn(mutate, file)),
        file
      ).toHaveLength(1);
    expect(new Set(both.map((c) => c.thresholds.break)).size).toBe(1);
  });

  // A part that has no job is never checked, and a report that nobody uploads is lost.
  it('have a job each in CI, side by side, which uploads its own report', async () => {
    const reports = (await Promise.all(RUNS.map(load))).map(
      // Stryker's default.
      (c) => c.htmlReporter?.fileName ?? 'reports/mutation/mutation.html'
    );
    expect(new Set(reports).size).toBe(RUNS.length);
    const workflow = read('.github/workflows/mutation.yml');
    const jobs = [
      ...workflow.matchAll(/^ +- package: (\S+)\n +report: (\S+)$/gm),
    ].map(([, part, report]) => ({ part, report }));
    expect(jobs).toEqual(
      RUNS.map(({ part }, i) => ({ part, report: reports[i] }))
    );
    expect(workflow).toContain(
      'run: pnpm mutation --only=${{ matrix.package }}\n'
    );
    expect(workflow).toContain('path: ${{ matrix.report }}\n');
    // One that fails must not end the other one.
    expect(workflow).toContain('fail-fast: false\n');
  });
});

describe('stryker.config.mjs', () => {
  // Stryker does not read .gitignore, and a later `!` pattern brings a file back.
  // So its own reader decides here, with our whole list. It is not part of
  // Stryker's API: after an update, this may have to find it again.
  it('copies no file that can hold a token', async () => {
    const load = (...file: string[]) =>
      import(pathToFileURL(path.join(REPO_ROOT, ...file)).href);
    const { default: config } = await load('stryker.config.mjs');
    const { ProjectReader } = await load(
      'node_modules/@stryker-mutator/core/dist/src/fs/project-reader.js'
    );
    const needed = [
      'packages/core/src/config.ts',
      'templates/node/manifest.json',
      'test-support/unit-guard.ts',
      'tools/misc/hello-world/manifest.json',
    ];
    const secret = [
      '.',
      'packages',
      'packages/core',
      'templates/node',
      'test-support',
      'tools',
      'tools/misc/hello-world',
    ].flatMap((folder) =>
      ['.m-control/config.json', '.env', '.env.local'].map((name) =>
        path.join(folder, name)
      )
    );
    for (const file of [...needed, ...secret]) {
      fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
      fs.writeFileSync(path.join(dir, file), 'marker');
    }

    const reader = new ProjectReader(fs.promises, console, {
      // Stryker's defaults, all of them ignored as well.
      tempDirName: '.stryker-tmp',
      incrementalFile: 'reports/stryker-incremental.json',
      htmlReporter: { fileName: 'reports/mutation/mutation.html' },
      jsonReporter: { fileName: 'reports/mutation/mutation.json' },
      ...config,
    });
    const cwd = vi.spyOn(process, 'cwd').mockReturnValue(dir);
    const copied: string[] = await reader
      .resolveInputFileNames()
      .finally(() => cwd.mockRestore());
    expect(copied.map((f) => posix(path.relative(dir, f))).sort()).toEqual(
      needed
    );
  });
});

describe('.gitignore', () => {
  it.each([
    // What a killed run leaves behind: `pnpm lint`, the boundaries, ruff and the
    // docs tests skip what git ignores.
    '.stryker-tmp/sandbox-x/README.md',
    'reports/mutation/x.html',
    // What can hold a token.
    'packages/core/.m-control/config.json',
    '.env',
    'tools/misc/hello-world/.env.local',
  ])('has %s', (file) => {
    const r = spawnSync('git', ['check-ignore', '-q', file], {
      cwd: REPO_ROOT,
    });
    expect(r.status).toBe(0);
  });
});

describe('.github/workflows/mutation.yml', () => {
  const workflow = read('.github/workflows/mutation.yml');

  /** The setup steps up to Node.js, without comments. Only CI needs the history. */
  const setup = (text: string) =>
    /- name: Checkout\n[\s\S]+?cache: 'pnpm'\n/
      .exec(text)?.[0]
      .replace(/^\s*(#.*)?\n/gm, '')
      .replace(/ +with:\n +fetch-depth: 0\n/, '');

  it('sets up the same toolchain as CI', () => {
    expect(setup(workflow)).toBeDefined();
    expect(setup(workflow)).toBe(setup(read('.github/workflows/ci.yml')));
  });

  // A moved file would switch the check off without a word.
  it('starts for files that exist', () => {
    const paths = [...workflow.matchAll(/^ {6}- (\S+)$/gm)].map((m) => m[1]);
    expect(paths).toEqual(
      expect.arrayContaining([
        'packages/core/**',
        'packages/agents/**',
        ...RUNS.flatMap((run) => [run.stryker, run.vitest]),
      ])
    );
    for (const p of paths) {
      const file = path.join(REPO_ROOT, p.replace(/\/\*\*$/, ''));
      expect(fs.existsSync(file), p).toBe(true);
    }
  });
});
