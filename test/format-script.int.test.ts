import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { stripVTControlCharacters } from 'util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * pnpm starts a script with cmd.exe on Windows and with sh elsewhere. cmd.exe
 * does not take single quotes for quotes: it passes them on, Prettier looks for
 * a file with that name, and `pnpm format` fails. Double quotes work in both.
 */

const REPO_ROOT = path.resolve(__dirname, '..');

function git(...args: string[]): string[] {
  const r = spawnSync('git', args, { cwd: REPO_ROOT, encoding: 'utf8' });
  expect(r.status, r.stderr).toBe(0);
  return r.stdout
    .split('\n')
    .filter((f) => f !== '' && fs.existsSync(path.join(REPO_ROOT, f)));
}

describe('package.json scripts', () => {
  // Read as text on Linux too, where single quotes would work.
  it.each(git('ls-files', 'package.json', '**/package.json'))(
    '%s: no single quotes, which cmd.exe does not understand',
    (file) => {
      const text = fs.readFileSync(path.join(REPO_ROOT, file), 'utf-8');
      const scripts: Record<string, string> = JSON.parse(text).scripts ?? {};
      const wrong = Object.entries(scripts).filter(([, s]) => s.includes("'"));
      expect(Object.fromEntries(wrong)).toEqual({});
    }
  );
});

describe('pnpm format', () => {
  let copy: string;

  // It writes, so it runs in a copy of the files, with the repo's Prettier.
  beforeAll(() => {
    copy = fs.mkdtempSync(path.join(os.tmpdir(), 'pnpm-format-'));
    const files = git(
      'ls-files',
      '*.ts',
      '*.mts',
      '*.js',
      '*.mjs',
      '*.html',
      '*.css',
      'package.json',
      '**/package.json',
      'pnpm-workspace.yaml',
      '.prettierrc',
      '.editorconfig'
    );
    for (const file of files) {
      fs.mkdirSync(path.dirname(path.join(copy, file)), { recursive: true });
      fs.copyFileSync(path.join(REPO_ROOT, file), path.join(copy, file));
    }
  });

  afterAll(() => {
    fs.rmSync(copy, { recursive: true, force: true, maxRetries: 5 });
  });

  it('finds and formats the files of the workspaces and the hooks', () => {
    const ugly = [
      'packages/agents',
      'packages/contracts',
      'packages/core',
      'packages/tokens',
      'apps/dashboard',
      'apps/hub',
      'apps/mctl',
    ].flatMap((pkg) =>
      ['src', 'test'].map((dir) => path.join(copy, pkg, dir, 'ugly.ts'))
    );
    // Its folder starts with a dot, which many globs skip.
    ugly.push(path.join(copy, '.claude', 'hooks', 'ugly.mjs'));
    for (const file of ugly) fs.writeFileSync(file, 'export const a = "b"');

    // On Windows the variable is called Path.
    const pathKey =
      Object.keys(process.env).find((k) => k.toUpperCase() === 'PATH') ??
      'PATH';
    const bin = path.join(REPO_ROOT, 'node_modules', '.bin');
    const r = spawnSync('pnpm format', {
      cwd: copy,
      encoding: 'utf8',
      shell: true,
      env: {
        ...process.env,
        [pathKey]: `${bin}${path.delimiter}${process.env[pathKey]}`,
      },
    });
    // Prettier uses colours on CI.
    const output = stripVTControlCharacters(r.stdout + r.stderr);
    expect(r.status, output).toBe(0);

    for (const file of ugly) {
      expect(fs.readFileSync(file, 'utf-8')).toBe("export const a = 'b';\n");
    }
    // `src/config.ts 12ms (unchanged)`, one line per file Prettier found.
    const found = [
      ...output.matchAll(/(\S+\.(?:ts|js|mjs|html|css)) \d+ms/g),
    ].map(([, file]) => file.replaceAll('\\', '/'));
    const workspaceFiles = git(
      'ls-files',
      'packages/*.ts',
      'apps/*.ts',
      'apps/*.mjs',
      'apps/*.html',
      'apps/*.css'
    ).map((f) => f.split('/').slice(2).join('/'));
    expect(found).toEqual(expect.arrayContaining(workspaceFiles));
    const hooks = git('ls-files', '.claude/hooks/*.mjs');
    expect(hooks).not.toHaveLength(0);
    expect(found).toEqual(expect.arrayContaining(hooks));
    // The CI log of the Windows job is the only place to see this at work.
    console.log(
      `pnpm format on ${process.platform}: ${found.length} files, ` +
        `${workspaceFiles.length + ugly.length - 1} of them in the workspaces, ` +
        `${found.filter((f) => f.startsWith('.claude/hooks/')).length} hooks`
    );
  }, 60_000);
});
