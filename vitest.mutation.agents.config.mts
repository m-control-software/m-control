import { defineConfig } from 'vitest/config';
// It also refuses to run outside of a throwaway home.
import core from './vitest.mutation.config.mts';

/** The tests that StrykerJS runs against each mutant of packages/agents. */
export default defineConfig({
  ...core,
  test: {
    ...core.test,
    include: ['packages/agents/test/**/*.test.ts'],
    // It runs a world for seconds and touches every line, so it would run for every mutant. A
    // rule needs a test that names it anyway.
    exclude: ['packages/agents/test/model.test.ts'],
  },
});
