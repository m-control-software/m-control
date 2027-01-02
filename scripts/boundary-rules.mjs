// The import rules of the repo, for scripts/boundaries.mjs (`pnpm boundaries`).
//
// Each row of the table "Dependency rules" in docs/ROADMAP.md §3 is one rule
// here, also for the packages that do not exist yet. Change the table first, then
// the rule, and its line in test/boundaries.int.test.ts.
//
// `from` and `to` are the conditions of a dependency-cruiser rule
// (https://github.com/sverweij/dependency-cruiser/blob/main/doc/rules-reference.md):
// regular expressions on paths from the repo root, always with `/`. A `$1` in
// `to` is what the first group in `from.path` matched.

const TABLE = 'docs/ROADMAP.md §3 "Dependency rules"';
const CONSTRAINTS = 'docs/architecture/constraints.md §1';

const CONTRACTS = '^packages/contracts/';
const CORE = '^packages/core/';
const AGENTS = '^packages/agents/';
const TOKENS = '^packages/tokens/';

/** Any npm package. pnpm keeps them in node_modules/.pnpm/<x>/node_modules/. */
const NPM = '(^|/)node_modules/';

const TEST_SUPPORT = '^test-support/';
/** Development code of a workspace: its tests in `test/` and `e2e/`, and at its top the config files of its tools. */
const DEV = '(?:test/|e2e/|[^/]+\\.config\\.m?[jt]s$)';
const TESTS = `^((packages|apps)/[^/]+/${DEV}|(templates/[^/]+|tools/[^/]+/[^/]+)/test/)`;
/** The config of ESLint at the root, which the one of a workspace adds to. */
const ROOT_CONFIG = '^eslint\\.config\\.mjs$';

/**
 * Apps other than the four below: a client of the hub with a build of its own,
 * such as a Stream Deck plugin. Name its folder here, and the rule `client`
 * applies to it. `kiosk` is C#, which this check cannot read: the rule is for the
 * day when somebody puts TypeScript there.
 */
const CLIENTS = ['kiosk'];

/** The folders that have a rule. Any other one fails the check. */
export const KNOWN_FOLDERS = [
  'packages/contracts',
  'packages/core',
  'packages/agents',
  'packages/tokens',
  'apps/hub',
  'apps/dashboard',
  'apps/mctl',
  'apps/hook',
  ...CLIENTS.map((name) => `apps/${name}`),
];

/**
 * A rule that lists what a folder may import. Itself is always allowed. Its tests
 * and config files may import the same, and test-support, npm packages and Node built-ins.
 * `folder` is a regular expression whose first group is the path of the folder.
 */
function mayImport(name, folder, { paths = [], builtins = false }, why) {
  // `unresolved` reports what leads nowhere; here it would match every rule.
  const outside = (allowed, node) => ({
    pathNot: ['^$1/', ...allowed],
    couldNotResolve: false,
    ...(node ? { dependencyTypesNot: ['core'] } : {}),
  });
  return {
    name,
    why,
    source: TABLE,
    rules: [
      {
        from: { path: folder, pathNot: TESTS },
        to: outside(paths, builtins),
      },
      {
        from: { path: `${folder}${DEV}` },
        to: outside([...paths, TEST_SUPPORT, NPM, ROOT_CONFIG], true),
      },
    ],
  };
}

const TABLE_RULES = [
  mayImport(
    'contracts',
    '^(packages/contracts)/',
    { paths: [`${NPM}zod/`] },
    'packages/contracts imports only zod, and no Node built-ins: it also runs in the browser.'
  ),
  mayImport(
    'core',
    '^(packages/core)/',
    { builtins: true },
    'packages/core imports only Node built-ins: every other part may build on it, so it builds on none.'
  ),
  mayImport(
    'agents',
    '^(packages/agents)/',
    { paths: [CONTRACTS, CORE], builtins: true },
    'packages/agents imports only contracts, core and Node built-ins: the CLI bundles it into one file, and agent SDKs and native addons ship binaries.'
  ),
  mayImport(
    'tokens',
    '^(packages/tokens)/',
    {},
    'packages/tokens imports nothing, no Node built-ins either: it also runs in the browser, and every client may use it.'
  ),
  mayImport(
    'hub-domain',
    '^(apps/hub/(?:src/)?domain)/',
    { paths: [CONTRACTS] },
    'The domain of the hub imports only itself and contracts, so that its logic can be tested without files, network or agents.'
  ),
  mayImport(
    'hub-app',
    '^(apps/hub/(?:src/)?app)/',
    {
      paths: ['^apps/hub/(src/)?domain/', CORE, CONTRACTS, AGENTS],
    },
    'The use cases of the hub import only its domain, core, contracts and agents. Node built-ins and npm packages belong in its adapters, which use the use cases and not the other way round (ROADMAP §7.3, hexagonal folders).'
  ),
  mayImport(
    'hub',
    '^(apps/hub)/(?!(?:src/)?(?:domain|app)/)',
    { paths: [CORE, CONTRACTS, AGENTS, NPM], builtins: true },
    'apps/hub imports only core, contracts, agents, Node built-ins and npm packages: the dashboard and the CLI are its clients, not parts of it.'
  ),
  mayImport(
    'dashboard',
    '^(apps/dashboard)/',
    { paths: [CONTRACTS, TOKENS, NPM] },
    'apps/dashboard imports only contracts, tokens and its UI packages: it runs in the browser and knows only the API of the hub.'
  ),
  mayImport(
    'mctl',
    '^(apps/mctl)/',
    { paths: [CORE, CONTRACTS, AGENTS], builtins: true },
    'apps/mctl imports only core, contracts, agents and Node built-ins: it starts the hub as a process and never imports it.'
  ),
  mayImport(
    'hook',
    '^(apps/hook)/',
    { builtins: true },
    'apps/hook imports only Node built-ins: an agent runs it on every event, so it has to start fast and by itself.'
  ),
  mayImport(
    'client',
    '^(apps/(?!(?:hub|dashboard|mctl|hook)/)[^/]+)/',
    { paths: [CONTRACTS, TOKENS, NPM], builtins: true },
    'A client imports only contracts, tokens and what its platform needs: it talks to the hub through its API.'
  ),
  mayImport(
    'tools',
    // A file outside a tool's folder may not import from the monorepo either.
    '^(tools/[^/]+/[^/]+|tools/[^/]+|tools)/',
    { paths: [NPM], builtins: true },
    'A tool imports nothing from the monorepo and no other tool: it is a process that knows only Tool Protocol v1.'
  ),
  mayImport(
    'templates',
    '^(templates/[^/]+|templates)/',
    { paths: [NPM], builtins: true },
    'A template becomes a tool, and a tool imports nothing from the monorepo.'
  ),
  mayImport(
    'hooks',
    '^(\\.claude/hooks)/',
    { paths: [NPM], builtins: true },
    'An agent hook script imports nothing from the monorepo: the agent runs it by itself, also when nothing is built.'
  ),
];

/** Rules for all code. */
const GENERAL_RULES = [
  {
    name: 'hub-store',
    why: 'Only apps/hub/src/adapters/store/ knows SQLite: everything else in the hub uses the interfaces of app/, so that the driver can be replaced and the file has one owner.',
    source: TABLE,
    rules: [
      {
        from: {
          path: '^apps/hub/',
          pathNot: ['^apps/hub/(src/)?adapters/store/', TESTS],
        },
        to: { path: '^(node:)?sqlite$' },
      },
    ],
  },
  {
    name: 'package-inside',
    why: 'A package is imported by its name, such as @m-control/core: what its src/index.ts does not export may change at any time.',
    source: CONSTRAINTS,
    rules: [
      {
        from: { path: '^((?:packages|apps)/[^/]+|[^/]+)' },
        to: {
          path: '^(packages|apps)/',
          pathNot: ['^$1/', '^(packages|apps)/[^/]+/src/index\\.ts$'],
        },
      },
      {
        // The right file, but by its path instead of the name.
        from: { path: '^((?:packages|apps)/[^/]+|[^/]+)' },
        to: {
          path: '^(packages|apps)/[^/]+/src/index\\.ts$',
          pathNot: '^$1/',
          dependencyTypes: ['local'],
        },
      },
    ],
  },
  {
    name: 'test-code-in-product',
    why: 'Product code does not import from a test folder: tests may import what product code may not.',
    source: TABLE,
    rules: [
      {
        from: { path: '^(packages|apps|tools|templates)/', pathNot: TESTS },
        to: { path: TESTS },
      },
    ],
  },
  {
    name: 'cycle',
    why: 'Files that import each other in a circle can only be understood, tested and moved together. Type-only imports count.',
    source: CONSTRAINTS,
    rules: [{ from: {}, to: { circular: true } }],
  },
  {
    name: 'unresolved',
    why: 'This import leads to no file. If it is a package, declare it in the package.json of the code that uses it and run pnpm install.',
    source: CONSTRAINTS,
    rules: [{ from: {}, to: { couldNotResolve: true } }],
  },
];

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

/**
 * Whether a package is declared depends on the package.json of the code that
 * imports it, so this rule is made from them. Product code needs it in
 * `dependencies` of its own; tests and the code outside the workspaces may also
 * use what the root declares.
 *
 * @param workspaces every workspace: `{ dir, manifest }`
 * @param root the package.json of the root
 */
function undeclaredPackage(workspaces, root) {
  const names = (...groups) => groups.flatMap((g) => Object.keys(g ?? {}));
  const forDevelopment = (m) => names(m.dependencies, m.devDependencies);
  const rootNames = forDevelopment(root);
  const npmPaths = (list) =>
    list.length > 0 ? [`${NPM}(${list.map(escapeRegExp).join('|')})/`] : [];
  // A workspace package leads to its own folder, not to node_modules.
  const otherWorkspaces = (dir, declared) =>
    workspaces
      .filter((w) => w.dir !== dir && !declared.includes(w.manifest.name))
      .map((w) => `^${escapeRegExp(w.dir)}/`);
  // `package-inside` reports the import by a relative path.
  const byName = (path) => ({ path, dependencyTypesNot: ['local'] });

  const rules = [
    {
      from: { path: '^(packages|apps|tools|templates)/', pathNot: TESTS },
      to: {
        path: NPM,
        dependencyTypesNot: ['npm', 'npm-optional', 'npm-peer'],
      },
    },
    {
      from: { path: [TESTS, '^(?!(packages|apps|tools|templates)/)'] },
      to: {
        path: NPM,
        pathNot: npmPaths(rootNames),
        dependencyTypesNot: ['npm', 'npm-dev', 'npm-optional', 'npm-peer'],
      },
    },
  ];
  for (const { dir, manifest } of workspaces) {
    const folder = `^${escapeRegExp(dir)}/`;
    const product = otherWorkspaces(dir, names(manifest.dependencies));
    const tests = otherWorkspaces(dir, [
      ...forDevelopment(manifest),
      ...rootNames,
    ]);
    if (product.length > 0) {
      rules.push({
        from: { path: folder, pathNot: TESTS },
        to: byName(product),
      });
    }
    if (tests.length > 0) {
      rules.push({ from: { path: `${folder}${DEV}` }, to: byName(tests) });
    }
  }
  const missing = otherWorkspaces(undefined, rootNames);
  if (missing.length > 0) {
    rules.push({
      from: { path: '^(?!(packages|apps|tools|templates)/)' },
      to: byName(missing),
    });
  }
  return {
    name: 'undeclared-package',
    why: 'A package is declared where it is used: product code needs it in the "dependencies" of its own package.json, and development packages are for tests.',
    source: CONSTRAINTS,
    rules,
  };
}

/** All rules: `{ name, why, source, rules: [{ from, to }] }`. */
export function boundaryRules(workspaces, root) {
  return [
    ...TABLE_RULES,
    ...GENERAL_RULES,
    undeclaredPackage(workspaces, root),
  ];
}

export const FOLDER_RULE = {
  name: 'folder-without-rule',
  why: 'Every folder under packages/ and apps/ needs a rule that says what it may import. Add a row to the table, a rule for it, and the folder to KNOWN_FOLDERS (a client of the hub only goes to CLIENTS).',
  source: TABLE,
};
