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

const INTEGRATION = '.int.test.ts';

/** Also for vitest.mutation.config.ts. */
export const UNIT_SETUP_FILES = [
  path.resolve(__dirname, 'test-support/unit-guard.ts'),
];

export default defineConfig({
  resolve: {
    // Tests run against sources: no build needed first, and a test never sees
    // a stale dist/. Keep in sync with `paths` in tsconfig.json.
    alias: {
      '@m-control/core': path.resolve(__dirname, 'packages/core/src/index.ts'),
      '@m-control/test-support': path.resolve(
        __dirname,
        'test-support/index.ts'
      ),
    },
  },
  test: {
    environment: 'node',
    // Which test belongs where: docs/ai/CODING-GUIDELINES.md -> "Tests".
    // `extends: true` gives a project everything above; without it, it has nothing.
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          include: testsNamed('.test.ts'),
          // Replaces the defaults, so they are repeated.
          exclude: [...configDefaults.exclude, `**/*${INTEGRATION}`],
          setupFiles: UNIT_SETUP_FILES,
        },
      },
      {
        extends: true,
        test: { name: 'integration', include: testsNamed(INTEGRATION) },
      },
    ],
  },
});
