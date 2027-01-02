import * as fs from 'fs';
import * as path from 'path';
import { pathToFileURL } from 'url';
import { OLDEST_PYTHON } from '@m-control/core';
import { describe, expect, it } from 'vitest';

/**
 * Agent configuration that no agent validates for us: a hook pointing at a
 * moved script fails silently on every edit, and a Copilot environment on a
 * different Node or Python than CI makes "works for the agent" mean something
 * else than "passes CI".
 */

const REPO_ROOT = path.resolve(__dirname, '..');
const read = (rel: string) =>
  fs.readFileSync(path.join(REPO_ROOT, rel), 'utf-8');

/** Every `node <script>` in a hook command, as a repo-relative path. */
function nodeScripts(commands: string[]): string[] {
  return commands.flatMap((c) =>
    [...c.matchAll(/node\s+"?(?:\$CLAUDE_PROJECT_DIR\/)?([^"\s]+)"?/g)].map(
      (m) => m[1]
    )
  );
}

describe('Claude Code hooks (.claude/settings.json)', () => {
  const settings = JSON.parse(read('.claude/settings.json'));
  const commands: string[] = Object.values(settings.hooks ?? {}).flatMap(
    (groups) =>
      (groups as Array<{ hooks: Array<{ command: string }> }>).flatMap((g) =>
        g.hooks.map((h) => h.command)
      )
  );

  it('registers the session-start and format hooks', () => {
    expect(nodeScripts(commands).sort()).toEqual([
      '.claude/hooks/format-edited-file.mjs',
      '.claude/hooks/session-start.mjs',
    ]);
  });

  it.each(nodeScripts(commands))('%s exists', (script) => {
    expect(fs.existsSync(path.join(REPO_ROOT, script))).toBe(true);
  });
});

describe('Claude Code agents (.claude/agents)', () => {
  const dir = path.join(REPO_ROOT, '.claude', 'agents');

  it.each(fs.readdirSync(dir))('%s names itself and real skills', (file) => {
    const frontmatter = /^---\n([\s\S]*?)\n---\n/.exec(
      read(`.claude/agents/${file}`)
    )![1];
    expect(/^name: (.+)$/m.exec(frontmatter)?.[1]).toBe(
      path.basename(file, '.md')
    );
    // A preloaded skill that was renamed is silently ignored.
    const skills = /^skills:\n((?: {2}- .+\n?)+)/m.exec(frontmatter)?.[1] ?? '';
    for (const [, skill] of skills.matchAll(/- (.+)/g)) {
      expect(
        fs.existsSync(
          path.join(REPO_ROOT, '.claude', 'skills', skill, 'SKILL.md')
        ),
        skill
      ).toBe(true);
    }
  });
});

describe('Cursor hooks (.cursor/hooks.json)', () => {
  const config = JSON.parse(read('.cursor/hooks.json'));
  const commands: string[] = Object.values(config.hooks ?? {}).flatMap(
    (entries) => (entries as Array<{ command: string }>).map((e) => e.command)
  );

  it('uses schema version 1 and formats after edits', () => {
    expect(config.version).toBe(1);
    expect(
      nodeScripts(
        config.hooks.afterFileEdit.map((e: { command: string }) => e.command)
      )
    ).toEqual(['.claude/hooks/format-edited-file.mjs']);
  });

  it.each(nodeScripts(commands))('%s exists', (script) => {
    // Project hooks run from the project root, so paths are repo-relative.
    expect(fs.existsSync(path.join(REPO_ROOT, script))).toBe(true);
  });
});

describe('Copilot setup steps', () => {
  const workflow = read('.github/workflows/copilot-setup-steps.yml');
  const ci = read('.github/workflows/ci.yml');

  it('defines the job name Copilot looks for', () => {
    expect(workflow).toMatch(/^ {2}copilot-setup-steps:\s*$/m);
  });

  it.each([
    'node-version-file: .nvmrc',
    /- name: Setup pnpm\n +uses: pnpm\/setup@[0-9a-f]{40} # v[\d.]+\n(?: {8}.+\n)+\n/,
    'python-version-file: .python-version',
    'node scripts/setup-linters.mjs',
  ])('pins the toolchain the same way CI does: %s', (step) => {
    const line = typeof step === 'string' ? step : step.exec(ci)?.[0];
    expect(line).toBeDefined();
    expect(ci).toContain(line);
    expect(workflow).toContain(line);
  });

  // The action then takes the version from package.json.
  it('names no pnpm version', () => {
    expect(ci + workflow).not.toMatch(/^ +version:/m);
  });
});

describe('CI jobs (.github/workflows/ci.yml)', async () => {
  /** The workflow without comments and blank lines. */
  const text = read('.github/workflows/ci.yml')
    .replace(/^\s*(#.*)?\n/gm, '')
    .replace(/ +#.*$/gm, '');
  const [head, body] = text.split(/^jobs:\n/m);
  /** Job id -> its text. */
  const jobs = Object.fromEntries(
    body
      .split(/^(?= {2}\S)/m)
      .map((job) => [/^ {2}([\w-]+):/.exec(job)?.[1] ?? job, job])
  );

  /** A step of `pnpm verify`; `run` is what it starts. */
  interface Step {
    name: string;
    run: string[];
  }
  /** They check little by themselves, and the others need what they make. So more than one part can have them. */
  const PREPARES = ['install', 'build'];
  const file = path.join(REPO_ROOT, 'scripts', 'verify-steps.mjs');
  const { plan, steps: allSteps } = (await import(
    pathToFileURL(file).href
  )) as { plan: (argv: string[]) => { run: Step[] }; steps: Step[] };
  /** Every step behind the build runs what it has made. */
  const names = allSteps.map(({ name }) => name);
  const RUN_THE_BUILD = names.slice(names.indexOf('build') + 1);

  // To the letter, because there are many ways to weaken a check and YAML has several
  // spellings for each: a filter for paths, `env`, `defaults`, 'if', "continue-on-error".
  // What is needed is added here, in this test and in the ones below.
  it('has no setting that this test does not know, for all jobs', () => {
    expect(head).toBe(
      [
        'name: CI',
        'on:',
        '  push:',
        '    branches: [main]',
        '  pull_request:',
        '    branches: [main]',
        '',
      ].join('\n')
    );
    expect(Object.keys(jobs)).toEqual([
      'ubuntu',
      'windows',
      'ci-ubuntu',
      'ci-windows',
    ]);
  });

  // The last anchor of a name before an alias is the one that counts. A second `&steps`, for example in the
  // name of a part, would give the jobs of Windows other steps.
  it('has one anchor and one alias, `&steps` and `*steps`', () => {
    expect(text.match(/[&*]\w*/g)).toEqual(['&steps', '*steps']);
  });

  // The jobs of Windows have the same ones, by the alias `*steps`.
  it('has no step that can be left out, or that can fail without a word', () => {
    const steps = jobs.ubuntu.split(/^ {4}steps: &steps\n/m)[1];
    // Without the versions of the actions, which change often.
    expect(steps.replace(/(uses: \S+)@\S+$/gm, '$1')).toBe(
      [
        '      - name: Checkout',
        '        uses: actions/checkout',
        '        with:',
        '          fetch-depth: 0',
        '      - name: Setup pnpm',
        '        uses: pnpm/setup',
        '        with:',
        '          install: false',
        '          node-version-file: false',
        '      - name: Setup Node.js',
        '        uses: actions/setup-node',
        '        with:',
        '          node-version-file: .nvmrc',
        "          cache: 'pnpm'",
        '      - name: Setup Python',
        '        uses: actions/setup-python',
        '        with:',
        '          python-version-file: .python-version',
        '      - name: Setup linters',
        '        run: node scripts/setup-linters.mjs',
        // Only a download that is spared: nothing is checked in it.
        '      - name: Cache the WebView2 SDK',
        "        if: runner.os == 'Windows'",
        '        uses: actions/cache',
        '        with:',
        '          path: ${{ runner.temp }}/webview2-sdk.nupkg',
        "          key: webview2-sdk-${{ hashFiles('scripts/kiosk-sdk.ps1') }}",
        '      - name: Verify',
        '        run: node scripts/verify.mjs ${{ matrix.verify }}',
        '        env:',
        '          TEMP: ${{ runner.temp }}',
        '          TMP: ${{ runner.temp }}',
        '          WEBVIEW2_SDK_PACKAGE: ${{ runner.temp }}/webview2-sdk.nupkg',
        '',
      ].join('\n')
    );
  });

  // A merge looks for the checks by name, and cannot tell two workflows apart.
  it('is the only workflow with a job of these names', () => {
    const named = fs
      .readdirSync(path.join(REPO_ROOT, '.github/workflows'))
      .filter((file) =>
        /name: .?pnpm verify/.test(read(`.github/workflows/${file}`))
      );
    expect(named).toEqual(['ci.yml']);
  });

  describe.each([
    { system: 'Ubuntu', id: 'ubuntu', result: 'pnpm verify', steps: '&steps' },
    {
      system: 'Windows',
      id: 'windows',
      result: 'pnpm verify (Windows)',
      steps: '*steps',
    },
  ])('the parts of $system', ({ system, id, result, steps }) => {
    const settings = jobs[id].split(/^(?= {6}- name:)/m)[0];
    const entries = settings
      .split(/^ {8}include:\n/m)[1]
      .split(/^ {4}steps:/m)[0];
    const parts = [...entries.matchAll(/- part: (.+)\n +verify: (.+)\n/g)].map(
      ([, name, args]) => {
        const { run } = plan(args.split(' '));
        return { name, run, steps: run.map((step) => step.name) };
      }
    );
    /** `1/2` for a part that runs the first half of the integration tests. */
    const shardOf = (run: Step[]) =>
      run
        .find((step) => step.name === 'test-integration')
        ?.run.find((arg) => arg.startsWith('--shard='))
        ?.slice('--shard='.length);

    it('have no setting that this test does not know', () => {
      const known = /^ {10}- part: .+\n {12}verify: .+\n/gm;
      expect(settings.replace(known, '')).toBe(
        [
          `  ${id}:`,
          `    name: ${system}, \${{ matrix.part }}`,
          `    runs-on: ${id}-latest`,
          // The CI budget (docs/ROADMAP.md §7.5). GitHub's own is six hours.
          '    timeout-minutes: 10',
          '    strategy:',
          '      fail-fast: false', // a failure in one part must not end the others
          '      matrix:',
          '        include:',
          `    steps: ${steps}`,
          '',
        ].join('\n')
      );
    });

    it('are all read by this test', () => {
      expect(parts.length).toBeGreaterThan(1);
      expect(parts).toHaveLength(entries.match(/^ *- /gm)!.length);
    });

    // A part that runs what was built has to build it, as it has to install: no runner has anything of another one.
    it('build where the build is run, and nowhere else', () => {
      const building = parts.filter((part) => part.steps.includes('build'));
      const running = parts.filter((part) =>
        part.steps.some((name) => RUN_THE_BUILD.includes(name))
      );
      expect(building).toEqual(running);
      for (const { name, steps } of running)
        expect(
          steps.findIndex((step) => RUN_THE_BUILD.includes(step)),
          name
        ).toBeGreaterThan(steps.indexOf('build'));
    });

    it('each install first, because each has a runner of its own', () => {
      for (const part of parts) {
        expect(part.steps[0], part.name).toBe('install');
      }
    });

    it.each(
      allSteps
        .map((step) => step.name)
        .filter(
          (name) => !PREPARES.includes(name) && name !== 'test-integration'
        )
    )('run %s once', (name) => {
      const having = parts.filter((part) => part.steps.includes(name));
      expect(having.map((part) => part.name)).toHaveLength(1);
    });

    // With all of 1/n to n/n, Vitest runs every file in exactly one of them. A part that
    // has the tests for itself runs them all, so it has no shard.
    it('run every integration test once', () => {
      const testing = parts.filter((p) => p.steps.includes('test-integration'));
      const all = testing.length;
      expect(
        testing.map(({ name, run }) => [name, shardOf(run)]).sort()
      ).toEqual(
        all === 1
          ? [['tests', undefined]]
          : testing.map((_, i) => [
              `tests ${i + 1} of ${all}`,
              `${i + 1}/${all}`,
            ])
      );
    });

    // GitHub skips a job when one that it needs did not pass, and a skipped check counts
    // as passed. So this one always runs, and asks for the one result that is good. It
    // needs the parts of its own system only.
    it(`are summed up as "${result}", the name that a merge looks for`, () => {
      expect(jobs[`ci-${id}`]).toBe(
        [
          `  ci-${id}:`,
          `    name: ${result}`,
          `    needs: ${id}`,
          '    if: always()',
          '    runs-on: ubuntu-latest',
          '    timeout-minutes: 10',
          '    steps:',
          '      - name: Every part passed',
          '        run: |',
          `          echo "The ${system} parts together: $RESULT"`,
          '          test "$RESULT" = success',
          '        env:',
          `          RESULT: \${{ needs.${id}.result }}`,
          '',
        ].join('\n')
      );
    });
  });
});

describe('Node version', () => {
  const nvmrc = read('.nvmrc').trim();

  // The session-start hook compares it as a number, and CI takes the newest of it.
  it('is a bare major version in .nvmrc', () => {
    expect(nvmrc).toMatch(/^\d+$/);
  });

  // The oldest that the hub was tried with, and that the installers accept: node:sqlite is a
  // release candidate from 24.15 on.
  it('is the major version of the minimum in "engines"', () => {
    const { node } = JSON.parse(read('package.json')).engines;
    expect(node).toMatch(/^>=\d+\.\d+$/);
    expect(/\d+/.exec(node)?.[0]).toBe(nvmrc);
  });

  // Newer types would offer an API that the runtime does not have.
  it.each(['packages/core/package.json', 'apps/mctl/package.json'])(
    'is the major version of @types/node in %s',
    (file) => {
      const range = JSON.parse(read(file)).devDependencies['@types/node'];
      expect(/^\^(\d+)\./.exec(range)?.[1]).toBe(nvmrc);
    }
  );
});

describe('Python version', () => {
  // `mctl` tells the user that an older one is too old, so CI has to test with this one,
  // and nothing may promise another.
  it.each([
    ['.python-version', `${OLDEST_PYTHON}\n`],
    ['tools/AGENTS.md', `Python ${OLDEST_PYTHON} or newer.`],
    ['ruff.toml', `target-version = "py${OLDEST_PYTHON.replace('.', '')}"`],
    [
      'openspec/specs/tool-protocol/spec.md',
      `can count on Python ${OLDEST_PYTHON} or newer.`,
    ],
  ])('is the oldest one of `mctl` in %s', (file, text) => {
    expect(read(file)).toContain(text);
  });
});

describe('TypeScript version', () => {
  // Pinned below 6.1: as of 2026-12, typescript-eslint and Angular 22 support
  // neither 6.1 nor 7.x. Lift it when both do, here and in package.json.
  const range = JSON.parse(read('package.json')).devDependencies.typescript;

  it('has a range that cannot reach 6.1', () => {
    expect(range).toMatch(/^~6\.0\.\d+$/);
  });

  // Read from the lockfile, which `pnpm install --frozen-lockfile` holds equal
  // to every package.json and pnpm-workspace.yaml. So it also shows what comes
  // in under another name ("npm:typescript@7.1.2"), and what "overrides" does to
  // the range above. A TypeScript that some other package brings along does not
  // count: the root still gets its own.
  it('is the only one in the workspace, and the root has it', () => {
    const importers = read('pnpm-lock.yaml')
      .split(/^importers:$/m)
      .at(-1)!
      .split(/^packages:$/m)[0];
    const found: string[] = [];
    let project = '';
    let name = '';
    for (const line of importers.split('\n')) {
      project = /^ {2}(\S+):$/.exec(line)?.[1] ?? project;
      name = /^ {6}(\S+):$/.exec(line)?.[1] ?? name;
      const version = /^ {8}version: (.+)$/.exec(line)?.[1];
      if (name === 'typescript' || version?.startsWith('typescript@')) {
        if (version) found.push(`${project} ${name} ${version}`);
      }
    }
    expect(found).toEqual([expect.stringMatching(/^\. typescript 6\.0\.\d+$/)]);
  });
});
