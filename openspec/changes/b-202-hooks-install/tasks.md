# Tasks

After part 1 is on `main`. Test first: each scenario of a delta gets a test that is seen failing.

## 1. The text of a settings file

- [ ] 1.1 `packages/agents/src/claude-hooks.ts`, pure, with a test for each scenario of "install adds", "can be
      repeated", "What belongs to others", "remove takes out", "install puts an edited handler right", "The hooks of
      agent-status" and "A file that cannot be understood" that needs no disk. The samples have hooks of another tool
      in the same event and group, unknown keys, tabs, CRLF, no last line, and both generations of the old hooks.
- [ ] 1.2 A test with random settings: `install` then `remove` gives back the content of before, and `install` twice is
      `install` once.
- [ ] 1.3 `packages/agents/src/claude-policy.ts` and its `node/` part, with the tests of
      `tools/agents/agent-status` for `hook-policy.js` carried over. `pnpm mutation --only=agents` meets its threshold.
- [ ] 1.4 `packages/agents/AGENTS.md`: the two files, and that a write is in `mctl` alone.

## 2. The commands

- [ ] 2.1 `install`, `remove`, `status` and `--profile` in `apps/mctl/src/commands/hub-hooks.ts`, with tests for the
      deltas of `cli` and of `agent-hook-settings` that need a disk: the backup and its three copies, a link, a file that
      changes between read and write, a file that cannot be read, a kill during the write, one profile of two. On Windows
      and on Linux.
- [ ] 2.2 No output has a path: a test runs every command with a home whose name is a marker, and looks for it.
- [ ] 2.3 `pnpm smoke` installs, reads the status and removes, in a throwaway home; `scripts/smoke-install.mjs` does it
      after an update and after a rollback, for the delta of `installation`.
- [ ] 2.4 With the real Claude Code on Linux, in a config folder of its own: `install`, a permission, the tile; then
      `remove`. Write what was seen into the pull request, also whether a running session picked the hooks up.

## 3. Documents

- [ ] 3.1 `apps/mctl/AGENTS.md`, the usage text, `QUICKSTART.md` (one line), `CHANGELOG.md`, the README of `agent-status`
      (its hooks are replaced by these), `docs/ROADMAP.md` §3. `pnpm verify` passes; quote its last line.

## Workflow follow-up

- Archive the change on the branch, with sync, before the HANDOFF.
- The steps for the owner of `design.md` go into the HANDOFF under "Not verified".
