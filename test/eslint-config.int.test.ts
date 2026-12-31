import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

/**
 * ESLint only lints a file that some `files` pattern in eslint.config.mjs
 * matches, and says nothing about the others. So this runs the `lint` scripts
 * from package.json with every rule switched off, and looks at the files.
 */

const REPO_ROOT = path.resolve(__dirname, '..');

function lintScript(pkg: string): string {
  const file = path.join(REPO_ROOT, pkg, 'package.json');
  return JSON.parse(fs.readFileSync(file, 'utf-8')).scripts.lint;
}

/** The targets of the `eslint …` command in a package's `lint` script. */
function lintTargets(pkg: string): string[] {
  const script = lintScript(pkg);
  const targets = /(?:^|&& )eslint ([^&]+)$/.exec(script)?.[1].split(' ') ?? [];
  // Without a target, lintFiles() would take the whole folder.
  expect(targets, `eslint targets in ${pkg}: "${script}"`).not.toEqual([]);
  // An option would need more than a list of files to imitate.
  expect(targets.filter((t) => t === '' || t.startsWith('-'))).toEqual([]);
  return targets;
}

/** Repo-relative paths, with forward slashes, that `pnpm lint` looks at. */
async function lintedFiles(): Promise<string[]> {
  const results = await Promise.all(
    [
      '.',
      'packages/agents',
      'packages/contracts',
      'packages/core',
      'packages/tokens',
      'apps/dashboard',
      'apps/hub',
      'apps/mctl',
    ].map((pkg) =>
      new ESLint({
        cwd: path.join(REPO_ROOT, pkg),
        ruleFilter: () => false,
      }).lintFiles(lintTargets(pkg))
    )
  );
  return results
    .flat()
    .map((r) => path.relative(REPO_ROOT, r.filePath).replaceAll('\\', '/'))
    .sort();
}

function trackedFiles(): string[] {
  const r = spawnSync('git', ['ls-files', '*.ts', '*.js', '*.mjs', '*.cjs'], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
  });
  expect(r.status, r.stderr).toBe(0);
  return r.stdout
    .split('\n')
    .filter((f) => f !== '' && fs.existsSync(path.join(REPO_ROOT, f)));
}

describe('pnpm lint', () => {
  it('runs the lint scripts of the workspaces', () => {
    expect(lintScript('.')).toMatch(/(^|&& )pnpm --recursive run lint( &&|$)/);
  });

  it('reaches every tracked TS/JS file, hooks included', async () => {
    const linted = await lintedFiles();
    const missed = trackedFiles().filter((f) => !linted.includes(f));
    expect(missed).toEqual([]);
    expect(linted).toContain('.claude/hooks/session-start.mjs');
  }, 60_000);

  it.each([
    'packages/core/dist/index.js',
    'apps/mctl/dist/bundle/index.js',
    'apps/dashboard/dist/browser/main.js',
    'apps/dashboard/.angular/cache/x.js',
    'node_modules/eslint/lib/api.js',
    'tools/misc/hello-python/.venv/lib/x.js',
  ])('ignores %s', async (file) => {
    const eslint = new ESLint({ cwd: REPO_ROOT });
    expect(await eslint.isPathIgnored(path.join(REPO_ROOT, file))).toBe(true);
  });
});
