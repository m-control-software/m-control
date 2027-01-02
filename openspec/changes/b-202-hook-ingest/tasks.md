# Tasks

Test first: each scenario of a delta gets a test that is seen failing. Written against `main` after #90 and #93.

## 1. What is true today

- [x] 1.1 Read the five vendor pages of `design.md` again, and the changelog of Claude Code for the version that brought
      `args`; correct the table of facts and its dates. Done when the table has today's date and no line "not confirmed"
      that a page answers.
- [x] 1.2 Add `--part=hooks` to `scripts/record-claude-sessions.mjs` (design, decision 8), with tests in
      `test/record-claude-sessions.test.ts`: no value of a payload is in a line, and no setting outside of its own folder
      changes. The rule for the new kind of line is in the recorder, and `pnpm leaks` uses it; it fails on a line with a
      made-up path in it.
- [x] 1.3 Record on Linux with the real Claude Code: a permission, a denial, a question, an interrupt, a failed turn, a
      permission in auto mode, a helper that asks. Put the file next to the recordings of B-133. Write into the pull
      request what it says about the four questions of decision 8; correct the delta of `claude-sessions` if it
      contradicts it, and say so.

## 2. The contract

- [x] 2.1 `packages/contracts/src/hook-event.ts`: `HookEvent` (strict, patterns) and `HookEventTaken`; the route
      `hookEvent` in `ROUTES`; samples in `packages/contracts/test/samples.ts`, valid and not; `shapes.test.ts` knows
      that `ingest` has exactly one route. `CONTRACT_VERSION` plus one, `pnpm contracts`.
      `pnpm vitest run packages/contracts test/contracts` passes.

## 3. What an event does to a session

- [x] 3.1 `packages/agents/src/hook-facts.ts`, pure, with a test for each scenario of the delta of `agent-sessions`,
      and each row of the table of decision 4.
- [x] 3.2 `Sources` takes an event, finds the session by the id of the agent in every profile, and tells at once. Tests
      in `sources.test.ts`: another profile, an ended session, a new id after a new chat.
- [x] 3.3 Add hook events to the small world of `packages/agents/test/model.test.ts`, with the rule "no event ever
      lowers a wait" written a second time; run it with some hundred seeds.
- [x] 3.4 `packages/agents/src/claude-events.ts`, and `claude-recorded.test.ts` runs the recording of 1.3: what a tile
      shows in every recorded situation with the events, and the same as before without them.
- [x] 3.5 `pnpm mutation --only=agents` meets its threshold. `packages/agents/AGENTS.md`: the two new files, and the
      rule "a hook fact is applied before the table, and only adds".

## 4. The hub

- [x] 4.1 The command `hook` of the channel, in core and in the adapter, and the credential in `app/devices.ts`: tests for
      each scenario of "The local channel hands out the credential of the hooks", in `test/hub-devices.int.test.ts`.
- [x] 4.2 The handler, the limit of 1 kB, `isAction()` without `ingest`: tests in `api.test.ts` for each scenario of the
      delta of `hub-api`, and that the store and the audit are empty after events.
- [x] 4.3 `app/hook-events.ts`: at most 100 waiting, 5 s, the counters, one line a minute in the log with a word from a
      list. A test with ten thousand events, and one that reads the log for the name of an event.
- [x] 4.4 A demo hub: no command, no credential. `check.ts` tries one event in memory, and a test breaks it.
- [x] 4.5 `apps/hub/AGENTS.md`: the route that is no action, and what the log may say of an event.

## 5. The program

- [x] 5.1 The rule for `apps/hook/` in `scripts/boundary-rules.mjs`, with a case in its test that an import of `core`
      fails. ESLint and Prettier cover the folder.
- [x] 5.2 `apps/hook/report.js`, with unit tests for what it picks: each scenario of "sends three words", "reads a
      limited payload" and "says which harness ran it".
- [x] 5.3 `test/hook.int.test.ts`, on both systems, with the trial hub: the event arrives; no hub; a hub that hangs; a
      program in the place of the hub gets no connection to its port; standard output and standard error are empty in
      each; no child process. The name of the channel is the one of core for the same folders.
- [x] 5.4 `apps/hook/AGENTS.md` and `CLAUDE.md`: it prints nothing, imports nothing, and why. The table of paths in the
      root `AGENTS.md`, and the rule table of `docs/ROADMAP.md` §3.

## 6. `mctl hub hooks try`

- [x] 6.1 `apps/mctl/src/commands/hub-hooks.ts`, with tests for each scenario of the delta of `cli`; `pnpm smoke` runs
      it from the bundle in a throwaway home, and `scripts/smoke-install.mjs` through the launcher.
- [x] 6.2 `apps/mctl/AGENTS.md`, the usage text, `CHANGELOG.md`.

## 7. The rest of the documents

- [x] 7.1 A dated note in ADR-0015; `docs/architecture/constraints.md` §3 (the credential of the hooks; what a hook
      sends); the matrix of `docs/ROADMAP.md` §3 (no `http` hook); `REVIEW.md` (a new event on a list: can it hide a
      wait?). `pnpm verify` passes; quote its last line.

## Workflow follow-up

- Archive the change on the branch, with sync, before the HANDOFF.
- The steps for the owner of `design.md` go into the HANDOFF under "Not verified".
- Tell the orchestrator what the recording said about a permission in auto mode.
