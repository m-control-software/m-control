import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Vitest, createVitest } from 'vitest/node';

/**
 * The two projects in vitest.config.mts. A test file that no project includes never
 * runs, and nothing says so. A file in both runs twice. The convention itself is in
 * docs/ai/CODING-GUIDELINES.md -> "Tests".
 */

const REPO_ROOT = path.resolve(__dirname, '..');
const CONFIG = path.join(REPO_ROOT, 'vitest.config.mts');

const posix = (file: string) => file.replace(/\\/g, '/');

describe('Vitest projects', () => {
  let vitest: Vitest;
  /** Project name -> its files, relative to the root. */
  const files: Record<string, string[]> = {};

  beforeAll(async () => {
    vitest = await createVitest('test', {
      root: REPO_ROOT,
      config: CONFIG,
      watch: false,
    });
    for (const project of vitest.projects) {
      const { testFiles } = await project.globTestFiles();
      files[project.name] = testFiles.map((file) =>
        posix(path.relative(REPO_ROOT, file))
      );
    }
  }, 60_000);

  afterAll(() => vitest?.close());

  it('are unit and integration', () => {
    expect(Object.keys(files).sort()).toEqual(['integration', 'unit']);
  });

  it('divide the files by name', () => {
    const named = (file: string) => file.endsWith('.int.test.ts');
    expect(files.unit.filter(named)).toEqual([]);
    expect(files.integration.filter((file) => !named(file))).toEqual([]);
  });

  it('have every test file, each in exactly one of them', () => {
    // Also new files that are not added yet, so this fails before the commit.
    const inRepo = spawnSync(
      'git',
      ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
      { cwd: REPO_ROOT, encoding: 'utf8' }
    )
      .stdout.split('\0')
      .filter((file) => /\.(test|spec)\.[cm]?[jt]sx?$/.test(file))
      // They run in the tool that is made from the template.
      .filter((file) => !file.startsWith('templates/'))
      // `ng test` runs these.
      .filter((file) => !file.startsWith('apps/dashboard/test/'))
      // Playwright runs these.
      .filter((file) => !/^apps\/[^/]+\/e2e\/.*\.spec\.ts$/.test(file))
      .filter((file) => fs.existsSync(path.join(REPO_ROOT, file)));
    expect(inRepo).toContain('test/test-projects.int.test.ts');
    // Sorted lists and no sets: a file in both projects is there twice.
    expect(Object.values(files).flat().sort()).toEqual(inRepo.sort());
  });

  it('leave the tests of the dashboard to `pnpm test:unit`, which runs both', () => {
    const { scripts } = JSON.parse(
      fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf-8')
    );
    for (const name of ['test', 'test:unit']) {
      expect(scripts[name], name).toMatch(
        / && pnpm --filter @m-control\/dashboard run test$/
      );
    }
    // The root would not say so: `ng test` ignores a file with another name. One that only helps
    // the tests has no test in it.
    const folder = path.join(REPO_ROOT, 'apps/dashboard/test');
    const others = fs
      .readdirSync(folder)
      .filter((file) => !/(?<!\.int)\.test\.ts$/.test(file))
      .filter((file) =>
        /^\s*(?:it|test|describe)\b.*\(/m.test(
          fs.readFileSync(path.join(folder, file), 'utf-8')
        )
      );
    expect(others).toEqual([]);
  });

  // Without the aliases, a test would get the core in dist/, which can be old.
  it('both resolve the packages of this repo to their sources', () => {
    for (const project of vitest.projects) {
      const aliases = Object.fromEntries(
        project.vite.config.resolve.alias.map((alias) => [
          String(alias.find),
          posix(path.relative(REPO_ROOT, alias.replacement)),
        ])
      );
      expect(aliases, project.name).toMatchObject({
        '@m-control/agents': 'packages/agents/src/index.ts',
        '@m-control/contracts': 'packages/contracts/src/index.ts',
        '@m-control/core': 'packages/core/src/index.ts',
        '@m-control/tokens': 'packages/tokens/src/index.ts',
        '@m-control/test-support': 'test-support/index.ts',
      });
    }
  });
});

describe('the guard of the unit project', () => {
  let root: string;

  beforeAll(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'test-projects-'));
  });

  afterAll(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  /** Runs one test file with our config, in a folder of its own. */
  function runTests(name: string, content: string) {
    const dir = fs.mkdtempSync(path.join(root, 'run-'));
    fs.mkdirSync(path.join(dir, 'test'));
    fs.writeFileSync(path.join(dir, 'test', name), content);
    const report = path.join(dir, 'report.json');
    const r = spawnSync(
      process.execPath,
      [
        path.join(REPO_ROOT, 'node_modules', 'vitest', 'vitest.mjs'),
        'run',
        `--root=${dir}`,
        `--config=${CONFIG}`,
        // Not to stdout: the processes that a test starts write there too.
        '--reporter=json',
        `--outputFile=${report}`,
      ],
      { cwd: dir, encoding: 'utf8' }
    );
    const output = r.stdout + r.stderr;
    expect(fs.existsSync(report), output).toBe(true);
    const { testResults } = JSON.parse(fs.readFileSync(report, 'utf-8'));
    const [file] = testResults as Array<{
      message: string;
      assertionResults: Array<{ title: string; failureMessages: string[] }>;
    }>;
    return {
      status: r.status,
      output,
      /** Of the file as a whole, such as an error in afterAll. */
      message: file.message,
      /** Title -> what the test failed with, '' when it passed. */
      failures: Object.fromEntries(
        file.assertionResults.map((t) => [t.title, t.failureMessages.join()])
      ),
    };
  }

  /** One test for each way to start a process or to open a port. */
  const ATTEMPTS = `
    import { expect, it } from 'vitest';
    import * as cp from 'child_process';
    import { spawnSync } from 'node:child_process';
    import * as dgram from 'dgram';
    import * as http from 'http';
    import * as net from 'net';
    const node = process.execPath;
    const close = (s) => new Promise((done) => s.once('listening', () => s.close(done)));
    const end = (child) => new Promise((done) => child.once('close', done));
    it('spawn', () => end(cp.spawn(node, ['--version'])));
    it('spawnSync', () => { cp.spawnSync(node, ['--version']); });
    it('exec', () => end(cp.exec('exit 0')));
    it('execSync', () => { cp.execSync('exit 0'); });
    it('execFile', () => end(cp.execFile(node, ['--version'])));
    it('execFileSync', () => { cp.execFileSync(node, ['--version']); });
    it('fork', () => end(cp.fork(__filename, { execArgv: ['--version'] })));
    it('a named import', () => { spawnSync(node, ['--version']); });
    it('net', () => close(net.createServer().listen(0, '127.0.0.1')));
    it('http', () => close(http.createServer().listen(0, '127.0.0.1')));
    it('dgram', () => close(dgram.createSocket('udp4').bind(0, '127.0.0.1')));
  `;

  it('fails every test that starts a process or opens a port', () => {
    const { status, output, failures } = runTests('x.test.ts', ATTEMPTS);
    expect(status, output).toBe(1);
    expect(Object.keys(failures)).toHaveLength(11);
    for (const [title, failure] of Object.entries(failures)) {
      expect(failure, title).toContain('Rename the file to *.int.test.ts');
    }
  }, 60_000);

  it('allows all of it in the integration project', () => {
    const { status, output } = runTests('x.int.test.ts', ATTEMPTS);
    expect(status, output).toBe(0);
  }, 60_000);

  it('fails the file when the code under test hides the error', () => {
    const { status, output, message } = runTests(
      'x.test.ts',
      `import { it } from 'vitest';
       import { spawnSync } from 'child_process';
       it('passes', () => { try { spawnSync('git'); } catch {} });`
    );
    expect(status, output).toBe(1);
    expect(message).toContain('Rename the file to *.int.test.ts');
  }, 60_000);

  it('allows temporary files', () => {
    const { status, output } = runTests(
      'x.test.ts',
      `import { it } from 'vitest';
       import * as fs from 'fs';
       import * as os from 'os';
       import * as path from 'path';
       it('writes', () => {
         fs.rmSync(fs.mkdtempSync(path.join(os.tmpdir(), 'x-')), { recursive: true });
       });`
    );
    expect(status, output).toBe(0);
  }, 60_000);
});
