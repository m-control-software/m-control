import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * scripts/boundaries.mjs, the check behind the table "Dependency rules" in
 * docs/ROADMAP.md §3. A rule for a folder that does not exist yet never fires,
 * and a check that sees nothing passes. So every rule is tried on a small copy
 * of the target layout, and the run on this repo has to find something.
 */

const REPO_ROOT = path.resolve(__dirname, '..');
const SCRIPT = path.join(REPO_ROOT, 'scripts', 'boundaries.mjs');

function boundaries(dir: string) {
  const r = spawnSync(process.execPath, [SCRIPT, `--root=${dir}`], {
    encoding: 'utf8',
    // Vitest cannot stop it, so a run that hangs would never say so.
    timeout: 25_000,
  });
  if (r.error) throw new Error(`boundaries.mjs: ${r.error.message}`);
  // `✗ <rule>: <from> → <to>`, sorted, for toEqual.
  const found = [...r.stderr.matchAll(/^✗ (.+)$/gm)].map(([, v]) => v).sort();
  return { status: r.status, stdout: r.stdout, stderr: r.stderr, found };
}

/** The numbers of the last line: what the check has looked at. */
function counts(stdout: string) {
  const m = /(\d+) files \((\d+) TypeScript\), (\d+) imports/.exec(stdout);
  expect(m, stdout).not.toBeNull();
  const [files, typescript, imports] = m!.slice(1).map(Number);
  return { files, typescript, imports };
}

// Each test starts a Node of its own, which is slow on Windows.
vi.setConfig({ testTimeout: 30_000 });

let root: string;

function write(files: Record<string, string>) {
  for (const [file, content] of Object.entries(files)) {
    const target = path.join(root, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content);
  }
}

const json = (value: unknown) => JSON.stringify(value, null, 2);

/** Puts a package where pnpm does: a link into `.pnpm`, or into the workspace. */
function link(from: string, name: string, target: string) {
  const at = path.join(root, from, 'node_modules', name);
  fs.mkdirSync(path.dirname(at), { recursive: true });
  // A junction needs no special rights on Windows.
  fs.symlinkSync(path.join(root, target), at, 'junction');
}

function install(name: string, ...users: string[]) {
  const store = `node_modules/.pnpm/${name.replace('/', '+')}@1.0.0/node_modules/${name}`;
  write({
    [`${store}/package.json`]: json({ name, exports: './index.mjs' }),
    [`${store}/index.mjs`]: 'export default 1;',
  });
  for (const user of users) link(user, name, store);
}

/** The whole target layout of ROADMAP §3, empty and without a violation. */
function layout() {
  const workspace = (names: string[]) =>
    Object.fromEntries(names.map((n) => [`@m-control/${n}`, 'workspace:*']));
  const npm = (names: string[]) =>
    Object.fromEntries(names.map((n) => [n, '1.0.0']));
  // Everything is declared everywhere, so that only the rule under test fires.
  const all = ['contracts', 'core', 'agents', 'tokens', 'hub'];
  const packages = [
    'packages/contracts',
    'packages/core',
    'packages/agents',
    'packages/tokens',
    'apps/hub',
    'apps/dashboard',
    'apps/mctl',
  ];
  write({
    '.gitignore': 'node_modules/\ndist/\n',
    'package.json': json({
      devDependencies: { ...npm(['vitest']), ...workspace(['core']) },
    }),
    'test-support/index.ts': "export { a } from '@m-control/core';",
  });
  for (const dir of packages) {
    const own = path.basename(dir);
    write({
      [`${dir}/package.json`]: json({
        name: `@m-control/${own}`,
        main: 'dist/index.js',
        dependencies: {
          ...npm(['zod', 'some-sdk']),
          ...workspace(all.filter((n) => n !== own)),
        },
        devDependencies: npm(['dev-tool']),
      }),
      [`${dir}/src/index.ts`]: 'export const a = 1;',
      [`${dir}/src/inside.ts`]: 'export const b = 1;',
    });
    for (const n of all.filter((x) => x !== own)) {
      link(dir, `@m-control/${n}`, n === 'hub' ? 'apps/hub' : `packages/${n}`);
    }
  }
  link('.', '@m-control/core', 'packages/core');
  install('zod', ...packages);
  install('some-sdk', ...packages);
  install('dev-tool', ...packages);
  install('vitest', '.');
  install('not-declared', '.');
}

beforeEach(() => {
  // The real path: on Windows the temp folder can be a short 8.3 name.
  root = fs.realpathSync.native(
    fs.mkdtempSync(path.join(os.tmpdir(), 'boundaries-'))
  );
  layout();
  // The check asks git for the files.
  const r = spawnSync('git', ['init', '--quiet'], { cwd: root });
  expect(r.status).toBe(0);
});

afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 });
});

const CORE = 'packages/core/src/index.ts';
const CONTRACTS = 'packages/contracts/src/index.ts';
const AGENTS = 'packages/agents/src/index.ts';
const TOKENS = 'packages/tokens/src/index.ts';
const HUB = 'apps/hub/src/index.ts';
const npmFile = (name: string) =>
  `node_modules/.pnpm/${name}@1.0.0/node_modules/${name}/index.mjs`;

/**
 * One line per rule of the table: a file, the imports it may have, and those it
 * may not, with the file each of them leads to.
 */
const TABLE: Array<{
  rule: string;
  file: string;
  allowed: string[];
  forbidden: Record<string, string>;
}> = [
  {
    rule: 'contracts',
    file: 'packages/contracts/src/x.ts',
    allowed: ['zod', './index'],
    forbidden: {
      'node:fs': 'fs',
      'some-sdk': npmFile('some-sdk'),
      '@m-control/core': CORE,
      '@m-control/agents': AGENTS,
    },
  },
  {
    rule: 'core',
    file: 'packages/core/src/x.ts',
    allowed: ['fs', 'node:path', './index'],
    forbidden: {
      zod: npmFile('zod'),
      '@m-control/contracts': CONTRACTS,
      '@m-control/agents': AGENTS,
    },
  },
  {
    rule: 'agents',
    file: 'packages/agents/src/x.ts',
    allowed: [
      '@m-control/contracts',
      '@m-control/core',
      'node:fs',
      'node:sqlite',
      './index',
    ],
    forbidden: { 'some-sdk': npmFile('some-sdk'), '@m-control/hub': HUB },
  },
  {
    rule: 'tokens',
    file: 'packages/tokens/src/x.ts',
    allowed: ['./index'],
    forbidden: {
      'node:fs': 'fs',
      zod: npmFile('zod'),
      '@m-control/contracts': CONTRACTS,
      '@m-control/core': CORE,
    },
  },
  {
    rule: 'hub-domain',
    file: 'apps/hub/src/domain/x.ts',
    allowed: ['@m-control/contracts', './y'],
    forbidden: {
      'node:fs': 'fs',
      zod: npmFile('zod'),
      '@m-control/core': CORE,
      '@m-control/agents': AGENTS,
      '../app/y': 'apps/hub/src/app/y.ts',
      '../adapters/y': 'apps/hub/src/adapters/y.ts',
      '../inside': 'apps/hub/src/inside.ts',
    },
  },
  {
    rule: 'hub-app',
    file: 'apps/hub/src/app/x.ts',
    allowed: [
      '@m-control/core',
      '@m-control/contracts',
      '@m-control/agents',
      '../domain/y',
      './y',
    ],
    forbidden: {
      'node:fs': 'fs',
      'some-sdk': npmFile('some-sdk'),
      '../adapters/y': 'apps/hub/src/adapters/y.ts',
      '../inside': 'apps/hub/src/inside.ts',
    },
  },
  {
    rule: 'hub',
    file: 'apps/hub/src/adapters/x.ts',
    allowed: [
      '@m-control/core',
      '@m-control/contracts',
      '@m-control/agents',
      'node:http',
      'some-sdk',
      '../app/y',
      '../domain/y',
      './y',
    ],
    forbidden: {
      '@m-control/tokens': TOKENS,
      '../../../mctl/src/inside': 'apps/mctl/src/inside.ts',
    },
  },
  {
    rule: 'dashboard',
    file: 'apps/dashboard/src/x.tsx',
    allowed: [
      '@m-control/contracts',
      '@m-control/tokens',
      'some-sdk',
      './index',
    ],
    forbidden: {
      'node:fs': 'fs',
      '@m-control/core': CORE,
      '@m-control/agents': AGENTS,
      '@m-control/hub': HUB,
    },
  },
  {
    rule: 'mctl',
    file: 'apps/mctl/src/x.ts',
    allowed: [
      '@m-control/core',
      '@m-control/contracts',
      '@m-control/agents',
      'node:fs',
      './index',
    ],
    forbidden: {
      '@m-control/hub': HUB,
      '@m-control/tokens': TOKENS,
      'some-sdk': npmFile('some-sdk'),
    },
  },
  {
    rule: 'hook',
    file: 'apps/hook/report.js',
    allowed: ['node:net', 'node:http', './y'],
    forbidden: {
      '@m-control/core': CORE,
      '@m-control/contracts': CONTRACTS,
      '../../tools/misc/two/index': 'tools/misc/two/index.js',
    },
  },
  {
    rule: 'tools',
    file: 'tools/misc/one/index.js',
    allowed: ['node:fs', './lib/y'],
    forbidden: {
      '@m-control/core': CORE,
      '../two/index': 'tools/misc/two/index.js',
      '../../../scripts/y.mjs': 'scripts/y.mjs',
    },
  },
  {
    rule: 'templates',
    file: 'templates/node-tool/index.js',
    allowed: ['node:fs', './y'],
    forbidden: {
      '@m-control/core': CORE,
      '../../tools/misc/two/index': 'tools/misc/two/index.js',
    },
  },
  {
    rule: 'hooks',
    file: '.claude/hooks/x.mjs',
    allowed: ['node:fs', './y.mjs'],
    forbidden: {
      '@m-control/core': CORE,
      '../../scripts/y.mjs': 'scripts/y.mjs',
    },
  },
];

/** What the relative imports of TABLE lead to. */
const TARGETS = {
  'apps/hub/src/domain/y.ts': 'export const y = 1;',
  'apps/hub/src/app/y.ts': 'export const y = 1;',
  'apps/hub/src/adapters/y.ts': 'export const y = 1;',
  'apps/hook/y.js': 'exports.y = 1;',
  'tools/misc/one/lib/y.js': 'exports.y = 1;',
  'tools/misc/two/index.js': 'exports.y = 1;',
  'templates/node-tool/y.js': 'exports.y = 1;',
  '.claude/hooks/y.mjs': 'export const y = 1;',
  'scripts/y.mjs': 'export const y = 1;',
};

/** Imports in the module system of the file. */
const importAll = (file: string, specifiers: string[]) =>
  specifiers
    .map((s) => (file.endsWith('.js') ? `require('${s}');` : `import '${s}';`))
    .join('\n');

describe('the table "Dependency rules"', () => {
  it('lets through what each row allows', () => {
    write(TARGETS);
    for (const { file, allowed } of TABLE) {
      write({ [file]: importAll(file, allowed) });
    }
    const r = boundaries(root);
    expect(r.found).toEqual([]);
    expect(r.status, r.stderr).toBe(0);
    const allowed = TABLE.flatMap((row) => row.allowed).length;
    // Plus the one of test-support.
    expect(counts(r.stdout).imports).toBe(allowed + 1);
  });

  it('reports what each row forbids, and nothing else', () => {
    write(TARGETS);
    const expected: string[] = [];
    for (const { rule, file, forbidden } of TABLE) {
      write({ [file]: importAll(file, Object.keys(forbidden)) });
      for (const to of Object.values(forbidden)) {
        expected.push(`${rule}: ${file} → ${to}`);
      }
    }
    // The only one that breaks two rules: it also reaches inside mctl.
    expected.push(
      'package-inside: apps/hub/src/adapters/x.ts → apps/mctl/src/inside.ts'
    );
    const r = boundaries(root);
    expect(r.found).toEqual(expected.sort());
    expect(r.status).toBe(1);
  });

  it('leaves SQLite to the store of the hub', () => {
    const line = "import 'node:sqlite';";
    write({
      'apps/hub/src/adapters/store/index.ts': line,
      'apps/hub/src/adapters/api.ts': line,
      'apps/hub/src/hub.ts': line,
      'apps/hub/test/store.test.ts': line,
    });
    expect(boundaries(root).found.map((it) => it.split(' → ')[0])).toEqual([
      'hub-store: apps/hub/src/adapters/api.ts',
      'hub-store: apps/hub/src/hub.ts',
    ]);
  });

  it('covers a file next to the tools', () => {
    write({
      'tools/shared.js': "require('@m-control/core');",
      'tools/misc/shared.js': "require('@m-control/core');",
      'tools/misc/one/index.js': "require('../shared');",
    });
    expect(boundaries(root).found).toEqual([
      `tools: tools/misc/one/index.js → tools/misc/shared.js`,
      `tools: tools/misc/shared.js → ${CORE}`,
      `tools: tools/shared.js → ${CORE}`,
    ]);
  });

  it('treats any other app as a client of the hub', () => {
    write({
      'apps/deck-plugin/package.json': json({
        dependencies: {
          'some-sdk': '1.0.0',
          '@m-control/contracts': 'workspace:*',
          '@m-control/core': 'workspace:*',
          '@m-control/agents': 'workspace:*',
          '@m-control/tokens': 'workspace:*',
          '@m-control/hub': 'workspace:*',
        },
      }),
      'apps/deck-plugin/src/good.ts': importAll('x.ts', [
        'some-sdk',
        'node:fs',
        '@m-control/contracts',
        '@m-control/tokens',
      ]),
      'apps/deck-plugin/src/bad.ts': importAll('x.ts', [
        '@m-control/hub',
        '@m-control/agents',
        '@m-control/core',
      ]),
    });
    for (const n of ['contracts', 'core', 'agents', 'tokens']) {
      link('apps/deck-plugin', `@m-control/${n}`, `packages/${n}`);
    }
    link('apps/deck-plugin', '@m-control/hub', 'apps/hub');
    link(
      'apps/deck-plugin',
      'some-sdk',
      'node_modules/.pnpm/some-sdk@1.0.0/node_modules/some-sdk'
    );
    const from = 'apps/deck-plugin/src/bad.ts';
    expect(boundaries(root).found).toEqual(
      [
        `client: ${from} → ${AGENTS}`,
        `client: ${from} → ${CORE}`,
        `client: ${from} → ${HUB}`,
        // It still has to be named, see below.
        'folder-without-rule: apps/deck-plugin',
      ].sort()
    );
  });
});

describe('a folder without a rule', () => {
  it.each(['packages/new', 'apps/new'])('%s fails the check', (dir) => {
    write({ [`${dir}/package.json`]: json({ name: '@m-control/new' }) });
    const r = boundaries(root);
    expect(r.status).toBe(1);
    expect(r.found).toEqual([`folder-without-rule: ${dir}`]);
    expect(r.stderr).toContain('scripts/boundary-rules.mjs');
    expect(r.stderr).toContain('docs/ROADMAP.md §3');
  });

  it('is not one that only holds ignored files', () => {
    write({ 'packages/gone/dist/index.js': '' });
    expect(boundaries(root).status).toBe(0);
  });
});

describe('tests', () => {
  const TESTS = [
    'packages/contracts/test/x.test.ts',
    'packages/core/test/x.test.ts',
    'packages/agents/test/x.test.ts',
    'packages/tokens/test/x.test.ts',
    'apps/hub/test/x.test.ts',
    'apps/dashboard/test/x.test.ts',
    'apps/dashboard/e2e/x.spec.ts',
    'apps/mctl/test/x.test.ts',
    'tools/misc/one/test/x.test.ts',
    'templates/node-tool/test/x.test.ts',
  ];

  it('may import test-support, development packages and built-ins', () => {
    for (const file of TESTS) {
      const own = file.startsWith('packages') || file.startsWith('apps');
      write({
        [file]: importAll(file, [
          'vitest',
          'node:fs',
          '@m-control/test-support',
          ...(own ? ['dev-tool', '../src/inside'] : []),
        ]),
      });
    }
    const r = boundaries(root);
    expect(r.found).toEqual([]);
    expect(r.status, r.stderr).toBe(0);
  });

  it('may not import a package that their product code may not', () => {
    write({
      'packages/core/test/x.test.ts': "import '@m-control/agents';",
      'apps/mctl/test/x.test.ts': "import '@m-control/hub';",
      'tools/misc/one/test/x.test.ts': "import '@m-control/core';",
    });
    expect(boundaries(root).found).toEqual([
      `core: packages/core/test/x.test.ts → ${AGENTS}`,
      `mctl: apps/mctl/test/x.test.ts → ${HUB}`,
      `tools: tools/misc/one/test/x.test.ts → ${CORE}`,
    ]);
  });

  it('are the only code that may import those', () => {
    write({
      'apps/hub/test/helper.ts': 'export const h = 1;',
      'apps/hub/src/x.ts': importAll('x.ts', [
        'dev-tool',
        'vitest',
        '@m-control/test-support',
        '../test/helper',
      ]),
      'tools/misc/one/index.js': "require('vitest');",
    });
    const from = 'apps/hub/src/x.ts';
    expect(boundaries(root).found).toEqual(
      [
        `undeclared-package: ${from} → ${npmFile('dev-tool')}`,
        `undeclared-package: ${from} → ${npmFile('vitest')}`,
        `hub: ${from} → test-support/index.ts`,
        `test-code-in-product: ${from} → apps/hub/test/helper.ts`,
        `undeclared-package: tools/misc/one/index.js → ${npmFile('vitest')}`,
      ].sort()
    );
  });
});

describe('a config file at the top of a workspace', () => {
  const withRoot = (up: string) =>
    importAll('x.mjs', ['dev-tool', 'node:fs', `${up}eslint.config.mjs`]);

  it('is development code, and may add to the one of the root', () => {
    write({
      'eslint.config.mjs': 'export default [];',
      'apps/dashboard/eslint.config.mjs': withRoot('../../'),
    });
    const r = boundaries(root);
    expect(r.found).toEqual([]);
    expect(r.status, r.stderr).toBe(0);
  });

  it('is one only there, so product code gets no development package by its name', () => {
    write({
      'eslint.config.mjs': 'export default [];',
      'apps/dashboard/src/x.config.mjs': withRoot('../../../'),
      'apps/dashboard/src/y.ts': importAll('x.ts', ['dev-tool']),
      'tools/misc/one/x.config.js': "require('../../../eslint.config.mjs');",
    });
    const from = 'apps/dashboard/src/x.config.mjs';
    expect(boundaries(root).found).toEqual(
      [
        `dashboard: ${from} → eslint.config.mjs`,
        `dashboard: ${from} → fs`,
        `undeclared-package: ${from} → ${npmFile('dev-tool')}`,
        `undeclared-package: apps/dashboard/src/y.ts → ${npmFile('dev-tool')}`,
        'tools: tools/misc/one/x.config.js → eslint.config.mjs',
      ].sort()
    );
  });

  it('is not imported by product code', () => {
    write({
      'apps/dashboard/eslint.config.mjs': 'export default [];',
      'apps/dashboard/src/x.ts': "import '../eslint.config.mjs';",
    });
    expect(boundaries(root).found).toEqual([
      'test-code-in-product: apps/dashboard/src/x.ts → apps/dashboard/eslint.config.mjs',
    ]);
  });
});

describe('the inside of a package', () => {
  const inside: Array<[string, string]> = [
    ['../../../packages/core/src/inside', 'packages/core/src/inside.ts'],
    ['../../../packages/core/src/index', CORE],
    ['@m-control/core/src/inside', 'packages/core/src/inside.ts'],
    ['../../../packages/core/dist/index.js', 'packages/core/dist/index.js'],
    ['../../../packages/core/package.json', 'packages/core/package.json'],
  ];

  it('cannot be imported, whatever the path', () => {
    write({ 'packages/core/dist/index.js': 'exports.a = 1;' });
    const expected = inside.map(([spec, to], i) => {
      const file = `apps/mctl/src/x${i}.ts`;
      write({ [file]: `import '${spec}';` });
      return `package-inside: ${file} → ${to}`;
    });
    expect(boundaries(root).found).toEqual(expected);
  });

  it('is closed to code outside the packages too', () => {
    write({
      'test/x.test.ts': "import '../packages/core/src/inside';",
      'scripts/x.mjs': "import '@m-control/core';",
    });
    expect(boundaries(root).found).toEqual([
      'package-inside: test/x.test.ts → packages/core/src/inside.ts',
    ]);
  });
});

describe('@m-control/core', () => {
  const importer = 'packages/contracts/src/x.ts';

  // A build resolves it to dist/, the tests to src/index.ts.
  it.each(['no dist/', 'a stale dist/'])('is core with %s', (state) => {
    if (state === 'a stale dist/') {
      write({ 'packages/core/dist/index.js': "require('gone');" });
    }
    write({
      [importer]: "import '@m-control/core';",
      'apps/mctl/src/x.ts': "import '@m-control/core';",
    });
    expect(boundaries(root).found).toEqual([
      `contracts: ${importer} → ${CORE}`,
    ]);
  });
});

describe('a package', () => {
  it('has to be declared where it is used', () => {
    const manifest = path.join(root, 'apps/hub/package.json');
    const { dependencies, ...rest } = JSON.parse(
      fs.readFileSync(manifest, 'utf-8')
    );
    delete dependencies['some-sdk'];
    delete dependencies['@m-control/core'];
    fs.writeFileSync(manifest, json({ ...rest, dependencies }));
    write({
      'apps/hub/src/x.ts': importAll('x.ts', [
        'zod',
        'some-sdk',
        '@m-control/core',
        'not-installed',
        'not-declared',
      ]),
      'scripts/x.mjs': "import 'not-declared';",
      'apps/hub/test/x.test.ts': importAll('x.ts', [
        '@m-control/core', // the root declares it
        'not-declared',
      ]),
    });
    const from = 'apps/hub/src/x.ts';
    expect(boundaries(root).found).toEqual(
      [
        `undeclared-package: ${from} → ${npmFile('some-sdk')}`,
        `undeclared-package: ${from} → ${CORE}`,
        `undeclared-package: ${from} → ${npmFile('not-declared')}`,
        `unresolved: ${from} → not-installed`,
        `undeclared-package: scripts/x.mjs → ${npmFile('not-declared')}`,
        `undeclared-package: apps/hub/test/x.test.ts → ${npmFile('not-declared')}`,
      ].sort()
    );
  });
});

describe('a cycle', () => {
  it('is reported once, with every file in it', () => {
    write({
      'packages/core/src/a.ts': "import './b';",
      'packages/core/src/b.ts': "import type { C } from './c';",
      'packages/core/src/c.ts': "export type C = 1; import './a';",
    });
    const r = boundaries(root);
    expect(r.found).toHaveLength(1);
    expect(r.found[0]).toMatch(/^cycle: /);
    for (const f of ['a', 'b', 'c']) {
      expect(r.found[0]).toContain(`packages/core/src/${f}.ts`);
    }
  });
});

describe('every form of an import', () => {
  const FORMS: Record<string, string> = {
    'x.ts import': "import { a } from '@m-control/core'; a;",
    'x.ts import for its effect': "import '@m-control/core';",
    'x.ts import that is not used': "import { a } from '@m-control/core';",
    'x.ts import type': "import type { a } from '@m-control/core';",
    'x.ts import { type }': "import { type a } from '@m-control/core';",
    'x.ts import() type': "export type A = import('@m-control/core').A;",
    'x.ts typeof import()': "export type A = typeof import('@m-control/core');",
    'x.ts export from': "export { a } from '@m-control/core';",
    'x.ts export * from': "export * from '@m-control/core';",
    'x.ts export type from': "export type { a } from '@m-control/core';",
    'x.ts import()': "export const p = import('@m-control/core');",
    'x.ts import = require': "import c = require('@m-control/core'); c;",
    'x.ts require()': "const c = require('@m-control/core'); c;",
    'x.tsx import()':
      "export const p = () => <a>{import('@m-control/core')}</a>;",
    'x.mts import': "import '@m-control/core';",
    'x.cts require()': "const c = require('@m-control/core'); c;",
    'x.js require()': "const { a } = require('@m-control/core'); a;",
    'x.js require() with backticks': 'const a = require(`@m-control/core`); a;',
    'x.js require() in a function':
      "exports.f = () => require('@m-control/core');",
    'x.js import()': "exports.p = import('@m-control/core');",
    'x.js import in JSDoc':
      "/** @type {import('@m-control/core').A} */ exports.a = 1;",
    'x.cjs require()': "require('@m-control/core');",
    'x.mjs import': "import '@m-control/core';",
    'x.mjs export from': "export { a } from '@m-control/core';",
    'x.jsx import': "import '@m-control/core'; export const x = <a />;",
    // Without `detectImportsInAmbientModules`, the first six pass unseen.
    'x.ts import in declare module':
      "declare module 'm' { import { a } from '@m-control/core'; export const b: typeof a; }",
    'x.ts export from in declare module':
      "declare module 'm' { export { a } from '@m-control/core'; }",
    'x.ts import = require in declare module':
      "declare module 'm' { import c = require('@m-control/core'); export = c; }",
    'x.ts import = require in declare namespace':
      "declare namespace N { import c = require('@m-control/core'); }",
    'x.ts import in declare module next to code':
      "declare module 'm' { import '@m-control/core'; } export const a = 1;",
    'x.d.ts import in declare module':
      "declare module 'm' { import { a } from '@m-control/core'; export const b: typeof a; }",
    'x.ts import() type in declare global':
      "declare global { interface W { a: import('@m-control/core').A } } export {};",
  };

  it('is seen', () => {
    const files = Object.keys(FORMS).map(
      (name, i) => `packages/contracts/src/form${i}/${name.split(' ')[0]}`
    );
    Object.values(FORMS).forEach((code, i) => write({ [files[i]]: code }));
    const { found } = boundaries(root);
    const missed = Object.keys(FORMS).filter(
      (_, i) => !found.includes(`contracts: ${files[i]} → ${CORE}`)
    );
    expect(missed).toEqual([]);
    expect(found).toHaveLength(files.length);
  });
});

// It gives any code a Node built-in, without an import. Without
// `detectProcessBuiltinModuleCalls`, all of these pass unseen.
describe('process.getBuiltinModule()', () => {
  const FORMS: Record<string, string> = {
    'x.ts': "export const f = process.getBuiltinModule('fs');",
    'x.ts with node:': "export const f = process.getBuiltinModule('node:fs');",
    'x.ts with backticks': 'export const f = process.getBuiltinModule(`fs`);',
    'x.ts with ?.': "export const f = process?.getBuiltinModule?.('fs');",
    'x.ts on globalThis':
      "export const f = globalThis.process.getBuiltinModule('fs');",
    'x.js': "exports.f = process.getBuiltinModule('fs');",
    'x.mjs': "export const f = process.getBuiltinModule('fs');",
    'x.mjs on globalThis':
      "export const f = globalThis.process.getBuiltinModule('fs');",
  };

  it('is seen as an import', () => {
    const files = Object.keys(FORMS).map(
      (name, i) => `packages/contracts/src/form${i}/${name.split(' ')[0]}`
    );
    Object.values(FORMS).forEach((code, i) => write({ [files[i]]: code }));
    const { found } = boundaries(root);
    const missed = Object.keys(FORMS).filter(
      (_, i) => !found.includes(`contracts: ${files[i]} → fs`)
    );
    expect(missed).toEqual([]);
    expect(found).toHaveLength(files.length);
  });

  it('is allowed where Node built-ins are', () => {
    write({ 'packages/core/src/x.ts': FORMS['x.ts'] });
    expect(boundaries(root).found).toEqual([]);
  });
});

describe('the message', () => {
  it('names the rule, both files, the reason and where the rule is', () => {
    write({ 'apps/mctl/src/x.ts': "import '@m-control/hub';" });
    const { stderr } = boundaries(root);
    expect(stderr).toContain(`✗ mctl: apps/mctl/src/x.ts → ${HUB}`);
    expect(stderr).toMatch(/starts the hub as a process/);
    expect(stderr).toContain('docs/ROADMAP.md §3');
    expect(stderr).toContain('scripts/boundary-rules.mjs');
    expect(stderr).toMatch(/1 violation/);
  });
});

describe('a check that sees nothing', () => {
  it('fails without TypeScript files', () => {
    for (const dir of ['packages', 'apps', 'test-support']) {
      fs.rmSync(path.join(root, dir), { recursive: true });
    }
    write({ 'scripts/x.mjs': "import 'node:fs';" });
    const r = boundaries(root);
    expect(r.status).toBe(2);
    expect(r.stderr).toMatch(/no import in a TypeScript file/);
  });

  it('fails outside a git repository', () => {
    fs.rmSync(path.join(root, '.git'), { recursive: true });
    expect(boundaries(root).status).toBe(2);
  });
});

describe('this repo', () => {
  it('has no violation, and the check has seen all of it', () => {
    const r = boundaries(REPO_ROOT);
    expect(r.status, r.stderr).toBe(0);

    const tracked = spawnSync('git', ['ls-files', '*.ts', '*.js', '*.mjs'], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
    })
      .stdout.split('\n')
      .filter((f) => f !== '' && fs.existsSync(path.join(REPO_ROOT, f)));
    const seen = counts(r.stdout);
    expect(seen.files).toBeGreaterThanOrEqual(tracked.length);
    expect(seen.typescript).toBeGreaterThanOrEqual(
      tracked.filter((f) => f.endsWith('.ts')).length
    );
    // At least the two imports that nearly every file has.
    expect(seen.imports).toBeGreaterThan(2 * tracked.length);
    // The CI log of the Windows job is the only place to see this at work.
    console.log(`boundaries on ${process.platform}: ${r.stdout.trim()}`);
  });

  it('is checked by `pnpm verify`, right after lint', () => {
    const r = spawnSync(
      process.execPath,
      [path.join(REPO_ROOT, 'scripts', 'verify.mjs'), '--only=?'],
      { encoding: 'utf8' }
    );
    expect(r.stderr).toContain(' lint, boundaries, ');
  });
});
