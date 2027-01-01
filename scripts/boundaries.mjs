// `pnpm boundaries`: which code may import which. The rules, with their reasons,
// are in scripts/boundary-rules.mjs; dependency-cruiser finds the imports.
//
//   node scripts/boundaries.mjs [--root=<repo root>]
//
// Exit codes: 0 no violation, 1 a violation, 2 the check could not run. The last
// one includes a run that saw nothing: dependency-cruiser does not fail on
// TypeScript that it cannot parse, and no rule fires on an import nobody saw.
//
// It does not see: a path put together at run time, `createRequire(…)('x')`,
// importScripts(), a script that is started as a process, and code that is not
// TypeScript or JavaScript, such as the Python and PowerShell tools. It sees
// `process.getBuiltinModule('fs')`, but not when that is written in another way:
// `process['getBuiltinModule']('fs')`, `const { getBuiltinModule } = process`, or
// `(globalThis as any).process.getBuiltinModule('fs')`.

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cruise, getAvailableTranspilers } from 'dependency-cruiser';
import {
  boundaryRules,
  FOLDER_RULE,
  KNOWN_FOLDERS,
} from './boundary-rules.mjs';

const CODE = /\.[cm]?[jt]sx?$/;
const TYPESCRIPT = /\.[cm]?tsx?$/;

function cannotRun(message) {
  console.error(`boundaries: ${message}`);
  process.exit(2);
}

function parseRoot(argv) {
  let root = fileURLToPath(new URL('..', import.meta.url));
  for (const arg of argv) {
    const m = /^--root=(.+)$/.exec(arg);
    if (!m) cannotRun(`unknown argument '${arg}'. Use --root=<repo root>.`);
    root = m[1];
  }
  // Imports are followed to real paths, so the root has to be one too.
  return realpathSync.native(root);
}

/** Files that git tracks or would add, from the root and with `/`. */
function repoFiles(root) {
  const r = spawnSync(
    'git',
    ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
    { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }
  );
  if (r.status !== 0) {
    cannotRun(`git ls-files failed: ${r.error?.message ?? r.stderr.trim()}`);
  }
  return [...new Set(r.stdout.split('\0'))].filter(
    (f) => f !== '' && existsSync(join(root, f))
  );
}

/** `packages/x` and `apps/x`, for every x that holds a file. */
function workspaceFolders(files) {
  const folders = files.map((f) => /^(?:packages|apps)\/[^/]+(?=\/)/.exec(f));
  return [...new Set(folders.filter(Boolean).map((m) => m[0]))];
}

function readManifest(root, dir) {
  const file = join(root, dir, 'package.json');
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf-8')) : undefined;
}

async function findImports(root, code, workspaces, rules) {
  // The names lead to the sources, as in the tests, so it does not matter
  // whether dist/ exists or is up to date. `$` means: the name and no more.
  const alias = {
    '@m-control/test-support$': join(root, 'test-support', 'index.ts'),
  };
  for (const { dir, manifest } of workspaces) {
    if (manifest.name) {
      alias[`${manifest.name}$`] = join(root, dir, 'src', 'index.ts');
    }
  }
  const { output } = await cruise(
    code,
    {
      baseDir: root,
      validate: true,
      ruleSet: {
        forbidden: rules.flatMap(({ name, why, rules: conditions }) =>
          conditions.map((c) => ({
            name,
            comment: why,
            severity: 'error',
            ...c,
          }))
        ),
      },
      doNotFollow: { path: '(^|/)(node_modules|dist)/' },
      moduleSystems: ['es6', 'cjs', 'tsd'],
      // Type-only imports count, in JSDoc too.
      tsPreCompilationDeps: true,
      detectJSDocImports: true,
      // Off by default, and then these pass unseen: an import inside
      // `declare module`, and `process.getBuiltinModule('fs')`.
      detectImportsInAmbientModules: true,
      detectProcessBuiltinModuleCalls: true,
      skipAnalysisNotInRules: true,
    },
    {
      alias,
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'types', 'default'],
      mainFields: ['module', 'main', 'types', 'typings'],
    }
  );
  return output;
}

/** One line and one reason per violation. */
function report(rule, what) {
  console.error(`✗ ${rule.name}: ${what}`);
  console.error(`    ${rule.why}`);
  console.error(
    `    Rule: ${rule.name} in scripts/boundary-rules.mjs, from ${rule.source}\n`
  );
}

const started = Date.now();
const root = parseRoot(process.argv.slice(2));

const typescript = getAvailableTranspilers().find(
  (t) => t.name === 'typescript'
);
if (!typescript?.available) {
  cannotRun(
    `dependency-cruiser cannot parse the installed TypeScript; it supports ${typescript?.version}. Update dependency-cruiser.`
  );
}

const files = repoFiles(root);
const code = files.filter((f) => CODE.test(f));
const folders = workspaceFolders(files);
const workspaces = folders
  .map((dir) => ({ dir, manifest: readManifest(root, dir) }))
  .filter((w) => w.manifest !== undefined);
const rules = boundaryRules(workspaces, readManifest(root, '.') ?? {});

// depcruise looks for package.json files from here.
process.chdir(root);
const { modules, summary } = await findImports(root, code, workspaces, rules);

const seen = new Map(modules.map((m) => [m.source, m.dependencies.length]));
const missed = code.filter((f) => !seen.has(f));
if (missed.length > 0) {
  cannotRun(`these files were not looked at: ${missed.join(', ')}`);
}
const countImports = (list) => list.reduce((sum, f) => sum + seen.get(f), 0);
const typescriptFiles = code.filter((f) => TYPESCRIPT.test(f));
if (countImports(typescriptFiles) === 0) {
  cannotRun(
    `found no import in a TypeScript file (${typescriptFiles.length} files), so the check sees nothing.`
  );
}

const unknown = folders.filter((dir) => !KNOWN_FOLDERS.includes(dir));
for (const dir of unknown) report(FOLDER_RULE, dir);
for (const v of summary.violations) {
  const rule = rules.find((r) => r.name === v.rule.name);
  const path = v.cycle ? v.cycle.map((m) => m.name) : [v.to];
  report(rule, [v.from, ...path].join(' → '));
}

const total = unknown.length + summary.violations.length;
const looked =
  `${code.length} files (${typescriptFiles.length} TypeScript), ` +
  `${countImports(code)} imports in ${((Date.now() - started) / 1000).toFixed(1)} s`;
if (total > 0) {
  console.error(
    `boundaries: ${total} violation${total === 1 ? '' : 's'}. Looked at ${looked}.`
  );
  process.exitCode = 1;
} else {
  console.log(`boundaries: no violation. Looked at ${looked}.`);
}
