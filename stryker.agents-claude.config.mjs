// The second half of the mutation tests of packages/agents: the files that know Claude Code. Everything but the
// list of the files is as in the first half, the threshold too. Start it with `pnpm mutation` only.

import agents from './stryker.agents.config.mjs';

export default {
  ...agents,
  mutate: ['packages/agents/src/claude-*.ts'],
  htmlReporter: { fileName: 'reports/mutation/agents-claude.html' },
};
