# Tasks

A test comes first in each task, and is seen failing. Each task leaves the branch green for the steps that it names, so
the work can be handed over after any of them. `design.md` has the decision behind each task. No task changes the
contract, the store, `mctl` or `agent-status`.

Run one step with `pnpm verify --only=<step>`. What only Windows can show is in group 7.

## 1. From a file to facts

- [ ] 1.1 `packages/agents/src/claude-file.ts`: the text of one session file to its picked fields, with the licence text
      of the port at its top. Tests: only the fields of the list come out; a text marked as secret in every value and
      every key of a file is in nothing that comes out; half a file, an empty one, a list, a number and a file above
      64 kB are "not readable", and nothing of them is in what is thrown or returned. Verify:
      `pnpm vitest run packages/agents/test/claude-file.test.ts`
- [ ] 1.2 The same file: picked fields to a `Reading`, as the table of decision 1 says. Tests: one for each row of that
      table, for each `entrypoint`, for the project of a path with `/` and with `\`, for a name that is `derived`, one
      that somebody gave and one of 300 characters, and for a `procStart` that is no number. Every result passes
      `checked()`. Verify: the same command
- [ ] 1.3 `packages/agents/src/processes.ts`: the table of decision 3, and the start time from a line of
      `/proc/<pid>/stat`. Tests: each row; a program whose name has `) ` in it; the state `Z`; a line that is too
      short. Verify: `pnpm vitest run packages/agents/test/processes.test.ts`

## 2. The source

- [ ] 2.1 `packages/agents/src/claude-registry.ts`: a `Source` over files and processes that are handed in. Tests with
      made-up ones: no folder is `absent`; a listing that throws is a failed read; only names of the pattern are
      opened, and a `.key` file fails the test when it is; never two files open at once; a file that goes away after
      the listing is not listed; half a file is tried once more and then "there, and not read"; the three times, and
      that `Sources` accepts the source. Verify: `pnpm vitest run packages/agents/test/claude-registry.test.ts`
- [ ] 2.2 The answer for `held`: a held session without a file is `gone`, `replaced`, or what its process is; also
      `replaced` when the file of its PID now names another start time. Tests for each, run through `Sources`, so that
      the tile is what `claude-sessions` says: closed terminal, forced end, reused PID, the file is gone and the
      process stays. Verify: the same command
- [ ] 2.3 The signal: a read that is aborted opens no further file and ends. Test: a file that never answers, the
      limit passes, and the next read of `Sources` starts. Verify: the same command
- [ ] 2.4 At most 500 files in one read: held first, then live processes, then by name, and one notice. Test: 2,000
      files of dead processes and 3 live ones. Verify: the same command
- [ ] 2.5 `Sources` gets the optional `onRead`. Tests in `sources.test.ts`: told once after a read that was taken,
      one that threw and one that was late; a function that throws makes that source `failed` and stops nothing; the
      rule of one read at a time holds as before. Verify: `pnpm vitest run packages/agents/test/sources.test.ts`

## 3. Start times

- [ ] 3.1 `packages/agents/src/start-times.ts`: the protocol and the life of the helper over a child that is handed
      in, with clocks that are handed in. Tests with a made-up child: an answer; an empty answer; no answer within
      2 s; a line of 100 characters; a PID that was not asked about; a child that ends; one that cannot start; started
      again after a minute, and every ten minutes after five failures; the first answer may take 60 s and no read
      waits for it; `ready` and each failure are told once; `stop()` closes the input, kills, and waits for nothing.
      Verify: `pnpm vitest run packages/agents/test/start-times.test.ts`
- [ ] 3.2 `packages/agents/src/node/`: `files.ts`, `proc.ts` and `powershell.ts`, a few lines each, with the command of
      decision 5 exactly. `claudeSource()` in `index.ts` puts everything together, by the platform: `/proc` on Linux,
      the helper on Windows, nothing elsewhere. Integration tests: a temporary folder (no folder, a link, a broken
      link, a file that goes away); on Linux a child process that is there with the start time of `/proc`, and gone
      after its end; a made-up program in the place of PowerShell that answers, hangs and ends, and that is gone
      after its parent was killed. Verify: `pnpm vitest run packages/agents/test/claude-node.int.test.ts`
- [ ] 3.3 The folder: `CLAUDE_CONFIG_DIR`, else `.claude` in the home folder as core finds it; a path that starts with
      `\\` is not read, with a notice. Tests for each, with a made-up environment. Verify: the command of 2.1
- [ ] 3.4 `stryker.agents.config.mjs` leaves `node/` out and says why; `packages/agents/AGENTS.md` has the new files
      and loses "no reader yet". Verify: `pnpm mutation --only=agents` meets its threshold, and
      `pnpm verify --only=boundaries`

## 4. The recordings

- [ ] 4.1 `packages/agents/test/recording.ts`: a recording to "the files and processes at time t", with made-up PIDs,
      folders and start times in the place of the stand-ins. Test: it gives the file of line 10 at its time, nothing
      before it, and the process of line 14. Verify: `pnpm vitest run packages/agents/test/recording.test.ts`
- [ ] 4.2 `packages/agents/test/claude-recorded.test.ts`: the real source on both recordings, one look a second at ten
      offsets, and one look at every recorded change. It names what a tile shows after each situation that
      decision 10 lists, and that no look ever gives a status that the table of decision 1 does not allow for
      what the file said. Verify: that file
- [ ] 4.3 `claude-code-sessions-windows-reused-pid.made-up.jsonl`, made from `forced-end`, with `madeUp` saying what
      was changed, and its line in the README of the fixtures. The table of `situations.ts` runs on the recordings
      for the kind `everything`. Verify: 4.2 has the rows, and `pnpm verify --only=leaks` accepts the new file

## 5. The hub

- [ ] 5.1 `apps/hub/src/app/sessions.ts`: the use case between the sources and the board, with clocks handed in.
      Tests: a change of a status is put at once; a `readAt` alone at most every 5 s, and 20 sessions give at most
      14,420 changes in an hour; `stale` within a second without a read; an ended session is put once, and gone after
      5 minutes by either clock; one that only was `starting` is gone at once; a dismissed one does not come back;
      nothing is put with a sensitivity. Verify: `pnpm vitest run apps/hub/test/sessions.test.ts`
- [ ] 5.2 `runHub()`: the source as the `else` of the demo, `@m-control/agents` in `apps/hub/package.json`, the log
      lines of decision 6, the stop first in `stop()` and in the `catch` of a start. `test/hub-sandbox.ts` compiles
      `packages/agents`. Tests in `test/hub-sessions.int.test.ts`, with a home of its own: a made-up file for a real
      child process is on the stream within 2 s; its status changes; the child is killed and the session is `ended`;
      a demo hub started next to it has none of it; the log has neither the folder nor the title; `mctl hub stop`
      takes no longer than without sessions. Verify: that file
- [ ] 5.3 `check.ts`: one read of made-up files in memory, through the same use case, to the stream of the command
      line. Tests in `check.test.ts`: it passes; it fails for a source that is refused and for a reader that gives
      nothing; it reads no folder and starts no process (the unit guard fails it otherwise). Verify:
      `pnpm vitest run apps/hub/test/check.test.ts`
- [ ] 5.4 The step `build-core`, `.claude/hooks/session-start.mjs` and `.github/workflows/copilot-setup-steps.yml`
      build `@m-control/agents` too; `CONTRIBUTING.md` says so. Verify: `test/agent-config.test.ts` and
      `test/hooks.int.test.ts`, and `pnpm verify --only=build` from a clean checkout
- [ ] 5.5 Every place that starts a hub in a throwaway home takes `CLAUDE_CONFIG_DIR` away: `test/hub-sandbox.ts`,
      `test/install-sandbox.ts`, `test-support/demo-hub.mts`, `scripts/smoke.mjs`, `scripts/smoke-page.mjs`,
      `scripts/smoke-install.mjs`, and the hub of `pnpm e2e`. Test: with the variable set to a folder that has a
      session file, a hub of the sandbox shows no session. Verify: `test/hub-sessions.int.test.ts`
- [ ] 5.6 The licence text of the port ships next to the bundle of the hub. Verify: `pnpm verify --only=build`, and
      `pnpm smoke` finds the text in the built version

## 6. The page and the docs

- [ ] 6.1 The two texts of an empty board in `apps/dashboard`, and their place in the kitchen sink. Verify:
      `pnpm test:unit`, and `pnpm look` after `pnpm build`
- [ ] 6.2 What looks for the old text: `scripts/smoke-page-stream.mjs`, `scripts/ui-shot.mjs`,
      `apps/dashboard/e2e/page.ts`, `apps/dashboard/test/app.test.ts`. Verify: `node scripts/smoke-page.mjs` and
      `pnpm e2e` after `pnpm build`; say in the HANDOFF when Chrome is missing here
- [ ] 6.3 `scripts/measure-sessions.mjs`: 20 made-up session files for 20 real child processes in a throwaway folder,
      60 reads of the real source, and it prints the CPU of one read and the memory of the process, and on Windows
      of the helper. Verify: it runs here and prints the three budgets of decision 9 next to its numbers; the numbers
      go into the HANDOFF
- [ ] 6.4 The documents of `design.md` → "Documents", and `CHANGELOG.md`. Verify: `pnpm verify --only=test-integration`
      for `test/docs.int.test.ts`, and `pnpm verify --only=specs`

## 7. What only Windows shows

These run in CI on Windows, and are skipped elsewhere by `runIf`. Write them with the others; CI decides. The commit
says what they add to the Windows job in seconds.

- [ ] 7.1 W1 and W2 of the design, in `test/hub-sessions.int.test.ts`: a hub started by `mctl hub start`, a made-up
      file for a real child with its real start time, and the session is verified within 60 s; the helper has no
      window. Verify: the Windows job of the pull request
- [ ] 7.2 W3 and W4: the PID of the helper from the log; gone within 5 s of `mctl hub stop`, and within 10 s of a
      kill of the hub. Verify: the same
- [ ] 7.3 W6: the script with the language mode set to constrained is told as a helper that failed, and the sessions
      are read as not verified. Verify: the same
- [ ] 7.4 The HANDOFF has the steps for the owner from `design.md`, with what CI showed for W1 to W6 next to them, and
      says plainly that nothing here ran on Windows

## Workflow follow-up

- Archive the change on the branch, after the tests pass and before the HANDOFF (`implement-item`, step 2.4).
- The orchestrator changes B-109 to an M and takes the helper out of B-203.
