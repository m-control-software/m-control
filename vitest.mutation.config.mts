import * as os from 'os';
import * as path from 'path';
import { defineConfig } from 'vitest/config';
import base from './vitest.config.mts';

/**
 * The tests that StrykerJS runs against each mutant. The projects of
 * vitest.config.mts do not work here: Stryker would start the integration tests too.
 */

// Tests and mutants of config.ts write a config file into the home folder. The real
// one holds tokens, so nothing runs unless scripts/mutation.mjs has moved the home.
const home = process.env.M_CONTROL_MUTATION_HOME;
if (!home || os.homedir() !== home) {
  throw new Error(
    'Mutation tests can overwrite the config file in your home folder, so they ' +
      'run only in a throwaway one. Use `pnpm mutation`, which makes it.'
  );
}

export default defineConfig({
  resolve: base.resolve,
  test: {
    environment: 'node',
    include: ['config', 'discovery', 'tools-roots', 'repo-manifests'].map(
      (name) => `packages/core/test/${name}.test.ts`
    ),
    // The same guard as in the unit project.
    setupFiles: [
      path.resolve(import.meta.dirname, 'test-support/unit-guard.ts'),
    ],
  },
});
