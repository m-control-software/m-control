import * as fs from 'fs';
import * as path from 'path';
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
    'python-version-file: .python-version',
    'node scripts/setup-linters.mjs',
  ])('pins the toolchain the same way CI does: %s', (line) => {
    expect(ci).toContain(line);
    expect(workflow).toContain(line);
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
    expect(jobs.ci).toContain('runs-on: ubuntu-latest');
    expect(jobs['ci-windows']).toContain('runs-on: windows-latest');
  });

  // Two jobs instead of a matrix, so only the Windows one can be path-filtered.
  // The price is two copies of the steps; this keeps them the same.
  it('runs the same steps on both', () => {
    expect(steps(jobs.ci)).toContain('run: node scripts/verify.mjs');
    expect(steps(jobs['ci-windows'])).toBe(steps(jobs.ci));
  });
});

describe('Node version', () => {
  const nvmrc = read('.nvmrc').trim();

  // The installers and the session-start hook compare it as a number.
  it('is a bare major version in .nvmrc', () => {
    expect(nvmrc).toMatch(/^\d+$/);
  });

  it('is the minimum in "engines"', () => {
    expect(JSON.parse(read('package.json')).engines.node).toBe(`>=${nvmrc}`);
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

  // A TypeScript that some other package brings along does not count: the root
  // still gets its own.
  it('is asked for by the root package.json only', () => {
    const workspaces: string[] = JSON.parse(read('package.json')).workspaces;
    const files = workspaces.flatMap((pattern) => {
      const found = fs.globSync(`${pattern}/package.json`, { cwd: REPO_ROOT });
      expect(found, `workspaces matching ${pattern}`).not.toEqual([]);
      return found.map((f) => f.replaceAll('\\', '/'));
    });

    // Every field, not only the *dependencies: "resolutions" would override
    // the range above, and may name it as "<package>/typescript".
    const asking = ['package.json', ...files].flatMap((file) =>
      Object.entries<unknown>(JSON.parse(read(file)))
        .filter(([, value]) =>
          Object.keys(Object(value)).some((k) => /(^|\/)typescript$/.test(k))
        )
        .map(([field]) => `${file}: ${field}`)
    );
    expect(asking).toEqual(['package.json: devDependencies']);
  });
});
