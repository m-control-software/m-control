// The mutation tests of packages/agents: a run of their own with a score of its own. In one run
// with core, a table that is tested completely would lift the score, and core could lose tests
// without anybody seeing it. Start it with `pnpm mutation` only.

import { availableParallelism } from 'node:os';
import core from './stryker.config.mjs';

export default {
  ...core,
  // The files that know Claude Code have a run of their own, stryker.agents-claude.config.mjs: all of them together
  // took more than the 15 minutes that a job has. Both have the same threshold, so no file is checked less than before.
  // `src/node/` is not in it: a few lines each over real files and processes. Their tests start processes, which
  // no unit test may, so every mutant there would survive.
  mutate: [
    'packages/agents/src/*.ts',
    '!packages/agents/src/index.ts',
    '!packages/agents/src/claude-*.ts',
  ],
  vitest: { ...core.vitest, configFile: 'vitest.mutation.agents.config.mts' },
  // Twice the mutants of core. A runner of GitHub has four cores.
  concurrency: Math.min(4, availableParallelism()),
  // Not the file of core, or `pnpm mutation` would leave only one of them.
  htmlReporter: { fileName: 'reports/mutation/agents.html' },
  // As in stryker.config.mjs: the lowest of the first three scores, rounded down, minus 5.
  thresholds: { high: 98, low: 95, break: 93 },
};
