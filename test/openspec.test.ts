import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { pathToFileURL } from 'url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

/**
 * scripts/openspec.mjs keeps OpenSpec inside the repo and off the network, and
 * scripts/specs.mjs is the `specs` step of `pnpm verify`. By itself OpenSpec
 * sends telemetry, keeps a list of projects and a config in the user's home,
 * and calls a check of nothing a success.
 */

const REPO_ROOT = path.resolve(__dirname, '..');
const WRAPPER = path.join(REPO_ROOT, 'scripts', 'openspec.mjs');
const SPECS = path.join(REPO_ROOT, 'scripts', 'specs.mjs');
const OPENSPEC = path.join(
  REPO_ROOT,
  'node_modules/@fission-ai/openspec/bin/openspec.js'
);
const TIMEOUT = 60_000;

let sandbox: string;
let home: string;
let project: string;
let requests: string;

beforeEach(() => {
  sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'mctl-openspec-'));
  home = path.join(sandbox, 'home');
  project = path.join(sandbox, 'project');
  requests = path.join(sandbox, 'requests.txt');
  fs.mkdirSync(home);
  fs.mkdirSync(project);
});

afterEach(() => {
  fs.rmSync(sandbox, { recursive: true, force: true, maxRetries: 5 });
});

/**
 * Runs a script the way a developer does in a terminal: not in CI, where
 * OpenSpec is quiet by itself, and with an empty home. A request is noted in
 * `requests` instead of sent.
 */
function runAsDeveloper(script: string, args: string[]) {
  const preload = path.join(sandbox, 'preload.mjs');
  fs.writeFileSync(
    preload,
    `import fs from 'node:fs';
     import https from 'node:https';
     const note = (url) => fs.appendFileSync(${JSON.stringify(requests)}, url + '\\n');
     globalThis.fetch = async (url) => { note(url); return new Response('{}'); };
     https.get = (url) => { note(url); throw new Error('no network in this test'); };
     Object.assign(process.stderr, {
       isTTY: true, cursorTo() {}, clearLine() {}, moveCursor() {},
     });`
  );

  const env: NodeJS.ProcessEnv = {
    ...process.env,
    HOME: home,
    USERPROFILE: home,
    APPDATA: path.join(home, 'AppData', 'Roaming'),
    LOCALAPPDATA: path.join(home, 'AppData', 'Local'),
    XDG_CONFIG_HOME: path.join(home, 'xdg-config'),
    XDG_DATA_HOME: path.join(home, 'xdg-data'),
    XDG_STATE_HOME: path.join(home, 'xdg-state'),
    NODE_OPTIONS: `--import=${pathToFileURL(preload).href}`,
  };
  for (const name of Object.keys(env)) {
    // Vitest sets NODE_ENV=test, which turns the version check off as well.
    if (/^(CI|NODE_ENV|DO_NOT_TRACK|OPENSPEC_.*)$/i.test(name)) {
      delete env[name];
    }
  }
  return spawnSync(process.execPath, [script, ...args], {
    cwd: project,
    env,
    encoding: 'utf-8',
  });
}

const INIT = 'init --tools claude --profile core --scope project'.split(' ');
const traces = () => ({
  home: fs.readdirSync(home, { recursive: true }),
  requests: fs.existsSync(requests) ? fs.readFileSync(requests, 'utf-8') : '',
});

describe('pnpm openspec', () => {
  it(
    'sends nothing and writes nothing outside the project',
    () => {
      for (const args of [
        INIT,
        ['update'],
        ['list', '--specs'],
        ['validate', '--all', '--strict'],
      ]) {
        const r = runAsDeveloper(WRAPPER, args);
        expect(r.status, r.stderr).toBe(0);
        expect(traces(), args[0]).toEqual({ home: [], requests: '' });
      }
      expect(fs.existsSync(path.join(project, 'openspec/config.yaml'))).toBe(
        true
      );
      // The steps in .claude/skills/README.md depend on this.
      const skill = path.join(project, '.claude/skills/openspec');
      expect(fs.lstatSync(skill).isSymbolicLink()).toBe(
        process.platform !== 'win32'
      );
    },
    TIMEOUT
  );

  // Without this, the test above could pass because it cannot see anything.
  it(
    'is needed: OpenSpec alone does both',
    () => {
      for (const args of [INIT, ['update']]) {
        const r = runAsDeveloper(OPENSPEC, args);
        expect(r.status, r.stderr).toBe(0);
      }
      expect(traces().home).toContain(
        path.join('xdg-data', 'openspec', 'projects.json')
      );
      expect(traces().requests).toMatch(/openspec\.dev/);
      expect(traces().requests).toMatch(/registry\.npmjs\.org/);
    },
    TIMEOUT
  );

  it('passes arguments, stdout and the exit code on', () => {
    fs.mkdirSync(path.join(project, 'openspec/specs'), { recursive: true });
    const list = runAsDeveloper(WRAPPER, ['list', '--specs', '--json']);
    expect(list.status).toBe(0);
    expect(JSON.parse(list.stdout)).toMatchObject({ specs: [] });

    expect(runAsDeveloper(WRAPPER, ['show', 'no such spec']).status).toBe(1);
  });
});

describe('pnpm specs', () => {
  const SCENARIO = '#### Scenario: It works\n- **WHEN** asked\n- **THEN** done';

  function writeSpec(capability: string, scenario: string): void {
    const dir = path.join(project, 'openspec/specs', capability);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(
      path.join(dir, 'spec.md'),
      `# ${capability}\n\n## Purpose\nA purpose that is long enough for the strict check of OpenSpec.\n\n` +
        `## Requirements\n\n### Requirement: Works\nIt SHALL work.\n\n${scenario}\n`
    );
  }

  it('passes on valid specs and says how many it saw', () => {
    writeSpec('one', SCENARIO);
    writeSpec('two', SCENARIO);
    const r = runAsDeveloper(SPECS, []);
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain('2 specs');
  });

  it('fails on a requirement without a scenario, and names the spec', () => {
    writeSpec('one', SCENARIO);
    writeSpec('two', '');
    const r = runAsDeveloper(SPECS, []);
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/spec\/two[\s\S]*at least one scenario/);
    expect(r.stderr).not.toContain('spec/one');
  });

  // OpenSpec itself says "No items found" and exits 0.
  it('fails when there is no spec, also when there is a change', () => {
    fs.mkdirSync(path.join(project, 'openspec/specs'), { recursive: true });
    expect(runAsDeveloper(SPECS, []).status).toBe(1);

    const change = path.join(project, 'openspec/changes/b-001-add-one');
    fs.mkdirSync(path.join(change, 'specs/one'), { recursive: true });
    fs.writeFileSync(
      path.join(change, 'proposal.md'),
      '## Why\nA reason that is long enough for the strict check of OpenSpec.\n\n## What Changes\n- One\n'
    );
    fs.writeFileSync(
      path.join(change, 'specs/one/spec.md'),
      `## ADDED Requirements\n\n### Requirement: Works\nIt SHALL work.\n\n${SCENARIO}\n`
    );
    const r = runAsDeveloper(SPECS, []);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('no spec');
    expect(r.stderr).not.toContain('b-001-add-one');
  });

  it('fails when OpenSpec cannot run, and shows why', () => {
    const r = runAsDeveloper(SPECS, []);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('No OpenSpec root found');
  });
});

describe('OpenSpec in this repo', () => {
  // In a package without this script, pnpm starts the OpenSpec binary of the
  // root instead, which writes to the user's home and sends telemetry.
  it('has the wrapper as `pnpm openspec` in every package', () => {
    const packages = ['packages', 'apps']
      .flatMap((parent) =>
        fs
          .readdirSync(path.join(REPO_ROOT, parent))
          .map((name) => `${parent}/${name}/package.json`)
      )
      .filter((file) => fs.existsSync(path.join(REPO_ROOT, file)));
    expect(packages).toContain('packages/core/package.json');

    const script = 'node ../../scripts/openspec.mjs';
    const without = packages.filter((file) => {
      const text = fs.readFileSync(path.join(REPO_ROOT, file), 'utf-8');
      return JSON.parse(text).scripts?.openspec !== script;
    });
    expect(without, `add to "scripts": "openspec": "${script}"`).toEqual([]);
  });

  // `openspec update` puts the skills into .agents/ and links to them. Git on
  // Windows checks a link out as a small text file: a dead skill.
  it('has real files in .claude/skills, and no .agents/', () => {
    const notFolders = fs
      .readdirSync(path.join(REPO_ROOT, '.claude/skills'), {
        withFileTypes: true,
      })
      .filter((d) => !d.isDirectory() && d.name !== 'README.md')
      .map((d) => d.name);
    expect(notFolders, 'see .claude/skills/README.md').toEqual([]);

    const tracked = spawnSync('git', ['ls-files', '.agents'], {
      cwd: REPO_ROOT,
      encoding: 'utf-8',
    });
    expect(tracked.status, tracked.stderr).toBe(0);
    expect(tracked.stdout).toBe('');
  });

  /** Every task that is not done. As in OpenSpec, only an `x` means done. */
  function openTasks(text: string): string[] {
    return text
      .split(/\r?\n/)
      .filter((line) =>
        /^\s*([-*+]|\d+[.)])\s*\[(\s*[^\]\sxX]?\s*\](?![([])|\s+\])/.test(line)
      );
  }

  it('sees an open task in every form that OpenSpec knows', () => {
    const open = ['- [ ] a', '  * [ ] b', '1. [ ] c', '- [] d', '- [~] e'];
    const other = ['- [x] f', '- [ X ] g', '- [h](h.md)', '- i [ ]', '[ ] j'];
    expect(openTasks([...open, ...other].join('\r\n'))).toEqual(open);
  });

  // `openspec archive --yes` archives a change with open tasks and exits with 0.
  it('has no open task in an archived change', () => {
    const archive = path.join(REPO_ROOT, 'openspec/changes/archive');
    const open = fs
      .readdirSync(archive, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .flatMap(({ name }) =>
        openTasks(
          fs.readFileSync(path.join(archive, name, 'tasks.md'), 'utf-8')
        ).map((task) => `${name}: ${task.trim()}`)
      );
    expect(
      open,
      'do it, or move what cannot be done here to the HANDOFF'
    ).toEqual([]);
  });
});
