import * as fs from 'fs';
import * as path from 'path';
import { pathToFileURL } from 'url';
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

describe('CI jobs (.github/workflows/ci.yml)', () => {
  /** Job id -> its text without comments and blank lines. */
  const jobs = Object.fromEntries(
    read('.github/workflows/ci.yml')
      .replace(/^\s*(#.*)?\n/gm, '')
      .split(/^jobs:\n/m)[1]
      .split(/^(?= {2}\S)/m)
      .map((job) => [/^ {2}([\w-]+):/.exec(job)![1], job])
  );
  const steps = (job: string) => job.split(/^ {4}steps:\n/m)[1];

  it('runs on Ubuntu and on Windows', () => {
    expect(Object.keys(jobs)).toEqual(['ci', 'windows', 'ci-windows']);
    expect(jobs.ci).toContain('runs-on: ubuntu-latest');
    expect(jobs.windows).toContain('runs-on: windows-latest');
  });

  // The CI budget (docs/ROADMAP.md §7.5). GitHub's own limit is six hours.
  it.each(Object.keys(jobs))('stops %s after 10 minutes', (job) => {
    expect(jobs[job]).toMatch(/^ {4}timeout-minutes: 10$/m);
  });

  // The price of two jobs is two copies of the steps; this keeps them the same.
  it('runs the same steps on both, and on Windows a part of `verify`', () => {
    const verify = 'run: node scripts/verify.mjs';
    expect(steps(jobs.ci)).toContain(`${verify}\n`);
    expect(steps(jobs.windows)).toBe(
      steps(jobs.ci).replace(`${verify}\n`, `${verify} \${{ matrix.verify }}\n`)
    );
  });

  it('lets no job or step be left out, or fail without a word', () => {
    expect(jobs.ci + jobs.windows).not.toMatch(
      /^[\s-]*(if|continue-on-error|exclude):/m
    );
  });

  describe('the parts of Windows', async () => {
    /** A step of `pnpm verify`; `run` is what it starts. */
    interface Step {
      name: string;
      run: string[];
    }
    const file = path.join(REPO_ROOT, 'scripts', 'verify-steps.mjs');
    const { plan, steps: allSteps } = (await import(
      pathToFileURL(file).href
    )) as { plan: (argv: string[]) => { run: Step[] }; steps: Step[] };

    const entries = jobs.windows
      .split(/^ {8}include:\n/m)[1]
      .split(/^ {4}steps:\n/m)[0];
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

    it('are all read by this test', () => {
      expect(parts.length).toBeGreaterThan(1);
      expect(parts).toHaveLength(entries.match(/^ *- /gm)!.length);
    });

    it('each install first, because each has a runner of its own', () => {
      for (const part of parts) {
        expect(part.steps[0], part.name).toBe('install');
      }
    });

    it.each(
      allSteps
        .map((step) => step.name)
        .filter((name) => name !== 'install' && name !== 'test-integration')
    )('run %s once', (name) => {
      const having = parts.filter((part) => part.steps.includes(name));
      expect(having.map((part) => part.name)).toHaveLength(1);
    });

    // With all of 1/n to n/n, Vitest runs every file in exactly one of them.
    it('run every shard of the integration tests once', () => {
      const testing = parts.filter((p) => p.steps.includes('test-integration'));
      expect(testing.map((part) => shardOf(part.run)).sort()).toEqual(
        testing.map((_, i) => `${i + 1}/${testing.length}`)
      );
      for (const { name, run } of testing) {
        expect(name).toBe(`tests ${shardOf(run)?.replace('/', ' of ')}`);
      }
    });

    it('all run to their end, also when one fails', () => {
      expect(jobs.windows).toMatch(/^ {6}fail-fast: false$/m);
    });
  });

  // GitHub skips a job when one that it needs did not pass, and a skipped check counts
  // as passed. So this one always runs, and asks for the one result that is good.
  it('sums Windows up under the name that a merge looks for', () => {
    expect(jobs['ci-windows']).toBe(
      [
        '  ci-windows:',
        '    name: pnpm verify (Windows)',
        '    needs: windows',
        '    if: always()',
        '    runs-on: ubuntu-latest',
        '    timeout-minutes: 10',
        '    steps:',
        '      - name: Every part passed',
        '        run: |',
        '          echo "The Windows parts together: $RESULT"',
        '          test "$RESULT" = success',
        '        env:',
        '          RESULT: ${{ needs.windows.result }}',
        '',
      ].join('\n')
    );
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
