import { defineConfig } from 'vitest/config';
// It also refuses to run outside of a throwaway home.
import core from './vitest.mutation.config.mts';

/** The tests that StrykerJS runs against each mutant of packages/agents. */
export default defineConfig({
  ...core,
  test: {
    ...core.test,
    include: ['packages/agents/test/**/*.test.ts'],
    exclude: [
      // They run a world and hours of recordings and touch every line, so they would run for every
      // mutant. A rule needs a test that names it anyway.
      'packages/agents/test/model.test.ts',
      'packages/agents/test/claude-recorded.test.ts',
      'packages/agents/test/claude-recorded-hooks.test.ts',
      // They start processes, and the guard refuses that here.
      'packages/agents/test/**/*.int.test.ts',
    ],
  },
});
