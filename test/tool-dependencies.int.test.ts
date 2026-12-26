import { spawnSync } from 'child_process';
import * as fs from 'fs';
import { isBuiltin } from 'module';
import * as path from 'path';
import { describe, expect, it } from 'vitest';

/**
 * An installed version holds the tracked files of every tool without its test/,
 * and no node_modules (ADR-0016). So a tool may need nothing else: no package, no
 * file of the rest of the repo, no file of its tests.
 */

const REPO_ROOT = path.resolve(__dirname, '..');

const files = spawnSync(
  'git',
  ['ls-files', '--cached', '--others', '--exclude-standard', 'tools'],
  { cwd: REPO_ROOT, encoding: 'utf8' }
)
  .stdout.split('\n')
  .filter((file) => file !== '' && fs.existsSync(path.join(REPO_ROOT, file)));

/** What an install copies. The same rule is in scripts/install.mjs. */
const installed = files.filter((file) => file.split('/')[3] !== 'test');

const read = (file: string) =>
  fs.readFileSync(path.join(REPO_ROOT, file), 'utf-8');

it('sees the tools', () => {
  expect(installed.length).toBeGreaterThan(50);
  expect(files.length).toBeGreaterThan(installed.length);
});

it('no tool has a package.json, so none can declare a dependency', () => {
  expect(
    files.filter((file) => path.basename(file) === 'package.json')
  ).toEqual([]);
});

describe('imports of JavaScript files', () => {
  // The extension runs in Chrome, which has importScripts() and no packages.
  const scripts = installed.filter((file) => /\.[cm]?js$/.test(file));

  it.each(scripts)('%s', (file) => {
    const wrong: string[] = [];
    const found = read(file).matchAll(
      /(?:\brequire\(|\bimport\(|\bfrom |^import )\s*(['"])([^'"\n]+)\1/gm
    );
    for (const [, , name] of found) {
      if (isBuiltin(name)) continue;
      const target = path.posix.join(path.posix.dirname(file), name);
      const inside = [target, `${target}.js`, `${target}/index.js`].some((t) =>
        installed.includes(t)
      );
      const own = file.split('/').slice(0, 3).join('/') + '/';
      if (!name.startsWith('.') || !inside || !target.startsWith(own))
        wrong.push(name);
    }
    expect(wrong).toEqual([]);
  });
});

describe('imports of Python files', () => {
  const scripts = installed.filter((file) => file.endsWith('.py'));
  const python = process.platform === 'win32' ? 'python' : 'python3';
  // Parsed by Python itself: a docstring can hold a line like an import.
  const PROGRAM = `
import ast, json, pathlib, sys
result = {}
for file in sys.argv[1:]:
    names = set()
    for node in ast.walk(ast.parse(pathlib.Path(file).read_text("utf-8"))):
        if isinstance(node, ast.Import):
            names.update(a.name.split(".")[0] for a in node.names)
        elif isinstance(node, ast.ImportFrom) and node.level == 0:
            names.add(node.module.split(".")[0])
    result[file] = sorted(names - set(sys.stdlib_module_names))
print(json.dumps(result))
`;
  const r = spawnSync(python, ['-c', PROGRAM, ...scripts], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
  });

  it.skipIf(r.error)('are of the standard library or the tool itself', () => {
    expect(r.status, r.stderr).toBe(0);
    const wrong = Object.entries(
      JSON.parse(r.stdout) as Record<string, string[]>
    ).flatMap(([file, names]) => {
      const own = file.split('/').slice(0, 3).join('/') + '/';
      const modules = scripts
        .filter((script) => script.startsWith(own))
        .map((script) => path.posix.basename(script, '.py'));
      return names
        .filter((name) => !modules.includes(name))
        .map((name) => `${file}: ${name}`);
    });
    expect(wrong).toEqual([]);
  });
});
