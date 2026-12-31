# Tasks

A test comes first in each task, and is seen failing. Each task leaves the branch green for the steps that it names, so
the work can be handed over after any of them. `design.md` has the decision behind each task. No task changes the
contract, the store, `mctl` or `agent-status`.

Run one step with `pnpm verify --only=<step>`. What only Windows can show is in group 7.

## 1. From a file to facts

- [x] 1.1 `packages/agents/src/claude-file.ts`: the text of one session file to its picked fields, with the licence text
      of the port at its top. Tests: only the fields of the list come out; a text marked as secret in every value and
      every key of a file is in nothing that comes out; half a file, an empty one, a list and a number are "not
      readable", and nothing of them is in what is thrown or returned. Verify:
      `pnpm vitest run packages/agents/test/claude-file.test.ts`
- [x] 1.2 The same file: picked fields to a `Reading`, as the table of decision 1 says. Tests: one for each row of that
      table, with `turn` `null` for `dialog open` and `verified` `false` for `shell`; each `entrypoint`; the project
      of a path with `/` and with `\`, and `~` for the home folder; a title only for `nameSource` `user`, none for
      `derived` and for any other word, and one of 300 characters is cut; a `statusUpdatedAt` of 9e15, of 0 and of a
      text gives `since` `null`; a `procStart` that is no number. Every result passes `checked()`. Verify: the same
      command
- [x] 1.3 `packages/agents/src/processes.ts`: the table of decision 3, and the start time from a line of
      `/proc/<pid>/stat`. Tests: each row; on Windows a start time that is no FILETIME of 2000 to 2100, on either
      side, is `unchecked` and never `replaced`; a program whose name has `) ` in it; the state `Z`; a line that is
      too short. Verify: `pnpm vitest run packages/agents/test/processes.test.ts`

## 2. The source

- [x] 2.1 `packages/agents/src/claude-registry.ts`: a `Source` over files and processes that are handed in. Tests with
      made-up ones: no folder is `absent`; a listing that throws is a failed read; only names of the pattern count,
      and a `.key` file fails the test when it is opened; a file is opened only when its PID is there, after a look
      that says it is a regular file of at most 64 kB, so no link and no FIFO; never two files open at once; a file
      that goes away after the listing is not listed; half a file is tried once more and then "there, and not read";
      the three times, and that `Sources` accepts the source. Verify:
      `pnpm vitest run packages/agents/test/claude-registry.test.ts`
- [x] 2.2 The answer for `held`: a held session without a file that was read is `gone`, `replaced`, or what its
      process is; `replaced` also when the file of its PID now names another start time, and, for a held session
      without a start time, another `sessionId`. The start time is asked for before the look whether the PID is
      there. Tests for each, run through `Sources`, so that the tile is what `claude-sessions` says: closed terminal,
      forced end, reused PID, the file is gone and the process stays, `/clear` with and without a start time.
      Verify: the same command
- [x] 2.3 The signal: a read that is aborted opens no further file and ends. Test: a file that never answers, the
      limit passes, and the next read of `Sources` starts. Verify: the same command
- [x] 2.4 The model on what the reader gives, through `Sources`: a menu in an idle session is "Probably idle" at ten
      reads in a row; a dialog after `busy` waits at ten reads in a row; 2,000 files of dead processes and 3 live
      ones open 3 files and give 3 sessions. Verify: the same command
- [x] 2.5 `Sources` gets the optional `onRead`. Tests in `sources.test.ts`: told once after a read that was taken,
      one that threw and one that was late; a function that throws makes that source `failed` and stops nothing; the
      rule of one read at a time holds as before. Verify: `pnpm vitest run packages/agents/test/sources.test.ts`

## 3. Start times

- [x] 3.1 `packages/agents/src/start-times.ts`, the protocol over a child that is handed in, with clocks that are
      handed in. Tests with a made-up child: nothing is started before the first question; the first question is the
      PID of the hub, and nothing else is written before its answer; `ready` only for a FILETIME, with up to 60 s for
      it; one batch at a time, matched in order; an answer for another PID than the next one is nonsense, as a line
      of 100 characters is; a read goes on after 2 s, and no later read asks while that batch is open; an answer that
      comes after 3 s is thrown away and never given to a later question. Verify:
      `pnpm vitest run packages/agents/test/start-times.test.ts`
- [x] 3.2 The same file, the life of the helper. Tests: ended after 10 s of silence and not after 2; a child that
      ends; one that cannot start; started again after a minute; not again after five failures in a row, told once;
      `ready` and each failure are told once; `stop()` closes the input, kills, and waits for nothing; turned off, it
      starts nothing and says so once. Verify: the same command
- [x] 3.3 The files of the first read wait: given when the helper is `ready` or has failed, when it is off, or after
      10 s; a file that comes later is given at once; on Linux nothing waits. Tests in `claude-registry.test.ts` with
      a made-up helper and clock: 20 stale files with reused PIDs are never given when the helper answers after 3 s.
      Verify: the command of 2.1
- [x] 3.4 `packages/agents/src/node/files.ts` and `proc.ts`, a few lines each. Integration tests: a temporary folder
      (no folder, a link, a broken link, a file that goes away, a FIFO and a link with the name of a session file);
      on Linux a child process that is there with the start time of `/proc`, and gone after its end. Verify:
      `pnpm vitest run packages/agents/test/claude-node.int.test.ts`
- [x] 3.5 `packages/agents/src/node/powershell.ts`: the command of decision 5 exactly, by the full path below
      `SystemRoot`, with an environment without `PSModulePath`; no helper without `SystemRoot`. Integration tests
      with a made-up program in its place: it answers, hangs and ends, and it is gone after its parent was killed.
      A unit test holds the command line and the environment. Verify: the same file
- [x] 3.6 `claudeSource()` in `index.ts` puts everything together, by the platform: `/proc` on Linux, the helper on
      Windows, nothing elsewhere. The folder: `CLAUDE_CONFIG_DIR`, else `.claude` in the home folder as core finds
      it; a path that starts with `\\` after it was normalised is not read, with a notice. `M_CONTROL_START_TIMES`:
      `off`, not set, and a value that is refused. Tests for each, with a made-up environment. Verify:
      `pnpm vitest run packages/agents/test/claude-source.test.ts`
- [x] 3.7 `stryker.agents.config.mjs` leaves `node/` out and says why; `packages/agents/AGENTS.md` has the new files
      and loses "no reader yet". Verify: `pnpm mutation --only=agents` meets its threshold, and
      `pnpm verify --only=boundaries`

## 4. The recordings

- [x] 4.1 `packages/agents/test/recording.ts`: a recording to "the files and processes at time t", with made-up PIDs,
      folders and start times in the place of the stand-ins. Test: it gives the file of line 10 at its time, nothing
      before it, and the process of line 14. Verify: `pnpm vitest run packages/agents/test/recording.test.ts`
- [x] 4.2 `packages/agents/test/claude-recorded.test.ts`: the real source on both recordings through `Sources`, one
      look a second at ten offsets, and one look at every recorded change. It names what a tile shows after each
      situation that decision 10 lists, that the menu of lines 185 to 187 never waits and the dialog of 198 to 205
      does, and that no look ever gives a status that the table of decision 1 does not allow for what the file said.
      Verify: that file
- [x] 4.3 `claude-code-sessions-windows-reused-pid.made-up.jsonl`, made from `forced-end`, with `madeUp` saying what
      was changed, and its line in the README of the fixtures. The table of `situations.ts` runs on the recordings
      for the kind `everything`. Verify: 4.2 has the rows, and `pnpm verify --only=leaks` accepts the new file

## 5. The hub

- [x] 5.1 What the hub needs before any of its code: `@m-control/agents` in `apps/hub/package.json`;
      `test/hub-sandbox.ts` compiles `packages/agents` for the trial hub; the step `build-core`,
      `.claude/hooks/session-start.mjs` and `.github/workflows/copilot-setup-steps.yml` build `@m-control/agents`
      too, and `CONTRIBUTING.md` says so. Verify: `test/agent-config.test.ts`, `test/hooks.int.test.ts`,
      `pnpm verify --only=boundaries`, `pnpm verify --only=typecheck`, and one of the `test/hub-*.int.test.ts`
- [x] 5.2 `apps/hub/src/app/sessions.ts`: the use case between the sources and the board, with clocks handed in.
      Tests: a change of a status is put at once; a `readAt` alone at most every 5 s, and 20 sessions give at most
      14,400 changes in an hour after the first one of each; `stale` within a second without a read; an ended
      session is put once, and gone after 5 minutes by either clock; one that only was `starting` is gone at once,
      and one that only was `unknown` after 5 minutes; a dismissed one does not come back; nothing is put with a
      sensitivity; a session that somebody else put on the board is never removed; a put that throws is told once
      with the PID, and the other sessions are put. Verify: `pnpm vitest run apps/hub/test/sessions.test.ts`
- [x] 5.3 `runHub()`: the source as the `else` of the demo, with `M_CONTROL_START_TIMES` from the environment, the log
      lines of decision 6, and the stop first in `stop()` and in the `catch` of a start. Unit tests for the log
      lines: none has a folder, a project or a title. Verify: `pnpm vitest run apps/hub`, and
      `pnpm verify --only=typecheck`
- [x] 5.4 `test/hub-sessions.int.test.ts`, with a home of its own: a made-up file for a real child process is on the
      stream within 2 s; its status changes; the child is killed and the session is `ended`; a demo hub started next
      to it has none of it; the log has neither the folder nor the title; `mctl hub stop` takes no longer than
      without sessions; a hub with a wrong `M_CONTROL_START_TIMES` does not start. Verify: that file
- [x] 5.5 `check.ts`: one read of made-up files in memory, through the same use case, to the stream of the command
      line. Tests in `check.test.ts`: it passes; it fails for a source that is refused and for a reader that gives
      nothing; it reads no folder and starts no process (the unit guard fails it otherwise). Verify:
      `pnpm vitest run apps/hub/test/check.test.ts`
- [x] 5.6 Every place that starts a hub in a throwaway home takes `CLAUDE_CONFIG_DIR` and `M_CONTROL_START_TIMES`
      away: `test/hub-sandbox.ts`, `test/install-sandbox.ts`, `test-support/demo-hub.mts`, `scripts/smoke.mjs`,
      `scripts/smoke-page.mjs`, `scripts/smoke-install.mjs`, and the hub of `pnpm e2e`. Test: with the first variable
      set to a folder that has a session file, a hub of the sandbox shows no session. Verify:
      `test/hub-sessions.int.test.ts`
- [x] 5.7 The licence text of the port ships next to the bundle of the hub. Verify: `pnpm verify --only=build`, and
      `pnpm smoke` finds the text in the built version

## 6. The page and the docs

- [ ] 6.1 The two texts of an empty board in `apps/dashboard`, and their place in the kitchen sink. Verify:
      `pnpm test:unit`, and `pnpm look` after `pnpm build`
- [ ] 6.2 What looks for the old text: `scripts/smoke-page-stream.mjs`, `scripts/ui-shot.mjs`,
      `apps/dashboard/e2e/page.ts`, `apps/dashboard/test/app.test.ts`. Verify: `node scripts/smoke-page.mjs` and
      `pnpm e2e` after `pnpm build`; say in the HANDOFF when Chrome is missing here
- [ ] 6.3 `scripts/measure-sessions.mjs`: 20 made-up session files for 20 real child processes and 500 for dead ones
      in a throwaway folder, 60 reads of the real source, and it prints the CPU of one read and the memory of the
      process, and on Windows of the helper. Verify: it runs here and prints the three budgets of decision 9 next to
      its numbers; the numbers go into the HANDOFF
- [ ] 6.4 The documents of `design.md` → "Documents", and `CHANGELOG.md`. Verify: `pnpm verify --only=test-integration`
      for `test/docs.int.test.ts`, and `pnpm verify --only=specs`

## 7. What only Windows shows

These run in CI on Windows, and are skipped elsewhere by `runIf`. Write them with the others; CI decides. The commit
says what they add to the Windows job in seconds.

- [x] 7.1 W1 and W2 of the design, in `test/hub-sessions.int.test.ts`: a hub started by `mctl hub start`, a made-up
      file for a real child with its real start time, and the session is verified within 60 s; the helper has no
      window; before the file was there, the hub had started no PowerShell. Verify: the Windows job of the pull
      request
- [x] 7.2 W3 and W4: the PID of the helper from the log; gone within 5 s of `mctl hub stop`, and within 10 s of a
      kill of the hub. With `M_CONTROL_START_TIMES=off`: the session is shown as not verified, and no PowerShell
      belongs to the hub. Verify: the same
- [x] 7.3 W6: the script with the language mode set to constrained is told as a helper that failed, and the sessions
      are read as not verified. Verify: the same
- [ ] 7.4 The HANDOFF has the steps for the owner from `design.md`, and the seven claims W1 to W7 as a list for the
      verifier, with what CI showed for each. It says plainly that nothing here ran on Windows

## Workflow follow-up

- Archive the change on the branch, after the tests pass and before the HANDOFF (`implement-item`, step 2.4).
- The orchestrator changes B-109 to an M, takes the helper out of B-203, and tells the owner of the exception for a
  session that only was `starting`.
