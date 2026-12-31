import * as path from 'path';
import { configDefaults, defineConfig } from 'vitest/config';

/** The places for tests, with the ending of the file name for one project. */
const testsNamed = (ending: string) => [
  `packages/*/test/**/*${ending}`,
  `apps/*/test/**/*${ending}`,
  // Standalone tools are not npm packages, but their protocol behaviour
  // still needs guarding — they are spawned as processes from these tests.
  `tools/**/test/**/*${ending}`,
  // Repo-wide checks: conformance of every tool, docs, scaffolding.
  `test/**/*${ending}`,
];

const ROOT = import.meta.dirname;
const INTEGRATION = '.int.test.ts';

export default defineConfig({
  resolve: {
    // Tests run against sources: no build needed first, and a test never sees
    // a stale dist/. Keep in sync with `paths` in tsconfig.json.
    alias: {
      '@m-control/agents': path.resolve(ROOT, 'packages/agents/src/index.ts'),
      '@m-control/contracts': path.resolve(
        ROOT,
        'packages/contracts/src/index.ts'
      ),
      '@m-control/core': path.resolve(ROOT, 'packages/core/src/index.ts'),
      '@m-control/tokens': path.resolve(ROOT, 'packages/tokens/src/index.ts'),
      '@m-control/test-support': path.resolve(ROOT, 'test-support/index.ts'),
    },
  },
  test: {
    environment: 'node',
    // By default, Vitest leaves one core free. In CI, nobody else needs it.
    maxWorkers: process.env.CI ? '100%' : undefined,
    // Which test belongs where: docs/ai/CODING-GUIDELINES.md -> "Tests".
    // `extends: true` gives a project everything above; without it, it has nothing.
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          include: testsNamed('.test.ts'),
          // Replaces the defaults, so they are repeated.
          exclude: [
            ...configDefaults.exclude,
            `**/*${INTEGRATION}`,
            // They need the compiler of Angular, so `ng test` runs them.
            'apps/dashboard/test/**',
          ],
          // Also in vitest.mutation.config.mts.
          setupFiles: [path.resolve(ROOT, 'test-support/unit-guard.ts')],
        },
      },
      {
        extends: true,
        test: {
          name: 'integration',
          include: testsNamed(INTEGRATION),
          // Not the default of 5 s: the first PowerShell on a fresh Windows runner takes
          // 4 to 5 s to start, and which test meets it depends on the shard.
          testTimeout: 20_000,
        },
      },
    ],
  },
});
