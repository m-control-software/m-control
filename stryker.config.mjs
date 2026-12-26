// StrykerJS changes core on purpose, one mutant at a time, and runs its unit
// tests. A mutant that no test notices survives, and shows a missing test.
// Start it with `pnpm mutation` only: scripts/mutation.mjs says why.

export default {
  // The runner is left out: its tests start real processes.
  mutate: [
    'packages/core/src/config.ts',
    'packages/core/src/discovery.ts',
    'packages/core/src/tools-roots.ts',
  ],
  testRunner: 'vitest',
  // By name: with pnpm, Stryker does not find it by itself.
  plugins: ['@stryker-mutator/vitest-runner'],
  vitest: {
    configFile: 'vitest.mutation.config.mts',
    // Stryker's default is threads. In a thread, os.homedir() ignores the HOME
    // that a test sets: the test of initConfig then writes to the home folder of
    // the process, and fails in every later run, whatever the mutant is.
    pool: 'forks',
  },
  coverageAnalysis: 'perTest',
  concurrency: 2,

  // Stryker copies the repo for each run, and does not read .gitignore. The first
  // patterns leave only what the tests need, such as the manifests of tools/ and
  // templates/. They bring back everything in those folders, so the last two keep
  // out what can hold a token. Keep them last: a later `!` that matches such a
  // file, like `!/packages/**`, brings it back.
  ignorePatterns: [
    '/*',
    '!/packages',
    '!/templates',
    '!/test-support',
    '!/tools',
    '!/package.json',
    '!/tsconfig*.json',
    '!/vitest*.config.mts',
    'dist',
    '.m-control',
    '.env*',
  ],
  // Also when the score is too low. After Ctrl+C the copy stays in
  // .stryker-tmp/; git ignores it, and you can delete it.
  cleanTempDir: 'always',

  // The HTML report goes to reports/mutation/mutation.html.
  reporters: ['clear-text', 'html'],
  // `break` is the lowest of the first three scores, rounded down, minus 5. Raise
  // it when the score rises, and never lower it (docs/ROADMAP.md §7.2).
  thresholds: { high: 90, low: 75, break: 72 },
};
