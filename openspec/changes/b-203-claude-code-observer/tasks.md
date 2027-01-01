# Tasks

**Not started: the owner answers the three questions of `design.md` first.** The tasks assume the advice, "1A 2A
3A". Another answer changes the task that names its question.

A test comes first in each task, and is seen failing. Each task leaves the branch green for the steps that it names.
`design.md` has the decision behind each task. No task changes the contract, the store, `mctl`, the page, the model
of B-201 or `agent-status`.

Run one step with `pnpm verify --only=<step>`.

## 1. From the end of a log to what it says

- [ ] 1.1 `packages/agents/src/claude-log.ts`, pure: the text of the end of a log to its last message, as decisions 1
      and 5 say. Tests: only the six fields come out; a marked text in every other value and every key, and a
      `credential` field, are in nothing that comes out or is thrown; the first line is dropped unless the text begins
      at the start of the file; a last line without a line break does not count; a line that is no JSON, a list or a
      number is skipped; lines of a helper, notes of Claude Code, lines without a time and lines of another kind do
      not count; of two messages the later one wins, wherever it stands, and of two with one time the one that stands
      later; a `stop_reason` that is neither of the two words leaves as "something else", and never as its text; a
      time outside of 2000 to 2100 is none. Verify: `pnpm vitest run packages/agents/test/claude-log.test.ts`
- [ ] 1.2 The same file: the last message to one of five words, `finished`, `failed`, `called`, `open` or `nothing`,
      with its time, and whether it counts: later than each of the four times of decision 2 that are known. Tests: one
      for each row of the table of decision 1, on the lines of the recordings with the numbers that the table names;
      `max_tokens` and a missing `stop_reason` are `open`; an error of the service with `end_turn` is `failed`;
      `nothing` is only a log without a message; each of the four times alone keeps an older message from counting.
      Verify: the same command

## 2. Finding and reading a log

- [ ] 2.1 `packages/agents/src/claude-logs.ts`: which log belongs to a session, what is kept about it, and when it is
      read again, over files that are handed in. Tests with made-up ones: an id that is no id looks for nothing; the
      folders are looked into one at a time, and at most 2,000; a found log is not looked for again; one that is not
      found is looked for again only after the time of the status changed, and not within 5 s, and only one is looked
      for in a read; a found one that is gone is looked for again at the next read, and of two the one that changed
      last counts; a log is read only when its size or its time of change differs; a link, a pipe and a folder with
      the name of a log are not opened; a new session id forgets the old log; what is thrown has fixed words and no
      path. Verify: `pnpm vitest run packages/agents/test/claude-logs.test.ts`
- [ ] 2.2 `packages/agents/src/node/logs.ts`: the few lines with `fs`: list `projects`, look at one name, read the last
      256 kB of a file at its place. Integration tests on a temporary folder: a log that grows between two reads; one
      that is removed after the look; one of 300 MB made with a hole is read as fast as a small one; a link and a FIFO
      are refused; on Windows, a log that another process has open for appending is read. Verify:
      `pnpm vitest run packages/agents/test/claude-node.int.test.ts`

## 3. "Done, not read"

- [ ] 3.1 `claude-file.ts` picks `promptedAt`, `sessionSince` and `startedAt`, each as a time or `null`. Tests: as for
      `statusUpdatedAt`. The marked-text test of B-109 still passes. Verify: `pnpm vitest run
      packages/agents/test/claude-file.test.ts`
- [ ] 3.2 `claude-registry.ts` asks for the log of a session that is `idle`, right after its session file, and hands
      in a turn that is over and finished, since the time of the answer, when the log says `finished` and that counts.
      It keeps for each session the start of the last `busy` that it read, and when it read that. Tests with made-up
      files: the rows of decision 2, with `/resume`, `claude --resume` after a read without a status, and `/compact`;
      a log that fails at the first look and is read at the second brings no old answer; a log is never open while
      another file is; no log is asked for while the file says `busy` or a wait other than a dialog; a log that fails
      leaves the reading of B-109 and says so once; the counts of decision 11. Verify: `pnpm vitest run
      packages/agents/test/claude-registry.test.ts`
- [ ] 3.3 `test/recording.ts` gives the log of a session at any time of a recording, as lines with a made-up text
      where the content was, and `made-up-files.ts` serves them. `claude-recorded.test.ts`: `SHOWN` gets the words of
      the table of decision 2 for `idle`; a second pass with every log 300 ms later; the first look at a session with
      a finished turn is `idle`. The table of situations still passes unchanged. Verify:
      `pnpm vitest run packages/agents/test/claude-recorded.test.ts packages/agents/test/situations.test.ts`

## 4. The three other rows

- [ ] 4.1 An error of the service: a turn that `failed`, verified. Tests: lines 239 to 241; a cut answer with its three
      notes and its error, as Linux wrote it; the next turn clears it. Verify: the command of 3.3
- [ ] 4.2 `dialog open`: a request of an unknown kind after a call of a tool; after a turn that finished or failed no
      request, and the reading of that turn, unless `busy` was read more than a second after its end; the second look
      after 400 ms for a dialog that is younger than a second. Tests: the seven rows of the table of decision 3, three
      of them on lines 185 to 205, four made up; the dialog of auto mode 0.3 s after the start of a turn, at ten
      offsets, and at the first look; the read is 0.4 s slower at most once for a dialog; a menu that is opened and
      closed between two reads brings no result back. The test of B-109 "a menu of an idle session never waits, and a
      dialog in a turn does" gets its second half from a made-up log without an end. Verify: the command of 3.3
- [ ] 4.3 `shell` with a log that has a message: read as `idle` (question 1; with 1B only an error and an end that is
      not known are). Tests: lines 136 to 145; Esc and an error while a command runs on; "Probably working" without a
      log. Verify: the command of 3.3
- [ ] 4.4 `pnpm mutation --only=agents` meets its threshold with the two new files in it; `node/logs.ts` is left out
      as the rest of `node/`. Verify: the command, and its score in the HANDOFF

## 5. The hub

- [ ] 5.1 `claudeSource()` puts the logs together for this machine; a config folder that is not read gives no logs
      either. `apps/hub/src/reading.ts` writes `session-log-not-read` with the PID and a word of a list, once for a
      session and word. Tests: the log of the hub has no path, no id of a session and no text. Verify:
      `pnpm vitest run apps/hub`
- [ ] 5.2 `apps/hub/src/check.ts`: one made-up log in memory for one of the two made-up sessions; the trial fails
      when that session is not `done` at its second read. Verify: `pnpm vitest run apps/hub/test/check.test.ts`
- [ ] 5.3 `test/hub-sessions.int.test.ts`: a made-up session file and log for a real child process. The stream shows
      `working`, then `done` within 3 s of the appended line; a marked text in the log is in no message and in no
      line of the log of the hub; a demo hub next to it reads no log. Verify:
      `pnpm vitest run test/hub-sessions.int.test.ts`

## 6. Measuring, and the documents

- [ ] 6.1 `scripts/measure-sessions.mjs`: its 20 made-up sessions get made-up logs, and it prints the looks and the
      reads next to the budgets of decision 11. With `--logs` it reads the ends of the real logs of this machine and
      prints only how many there are and the longest way from the start of their last message to their end, in kB. A
      new test, `test/measure-sessions.int.test.ts`: `--logs` on a throwaway config folder with a marked text prints
      no part of it and no path. Verify: `pnpm vitest run test/measure-sessions.int.test.ts`
- [ ] 6.2 The documents of `design.md`, "Documents", and `CHANGELOG.md`. Verify: `pnpm vitest run test/docs.int.test.ts`
- [ ] 6.3 `pnpm verify`, and its last line in the HANDOFF. Not checked here, for the HANDOFF: the eight steps for the
      owner on Windows, and what `--logs` prints on both machines.

## Workflow follow-up

- Sync the delta specs and archive the change on the branch, after the tests pass and before the HANDOFF.
- The orchestrator changes `BACKLOG.md`: what B-203 no longer has, and where the preview goes.
