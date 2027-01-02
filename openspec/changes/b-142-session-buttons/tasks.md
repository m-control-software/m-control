# Tasks

For one implementer, in this order. `design.md` has the decision behind each task.

- **Group 1 runs on Windows only, so CI is the only place that can say whether it works.** Push it first, alone, and go
  on with groups 2 to 4 while CI runs. Read its table in the log of the job `Windows, checks` before 3.3.
- A test comes first in each other task, and is seen failing. Run one step with `pnpm verify --only=<step>`.
- No task changes the store, `mctl`, the config, the statuses, `apps/kiosk/src/` or the helper for start times.
- After groups 1 and 5, note in the pull request how long `Windows, checks` took. Above 520 s, stop and tell the
  orchestrator.
- What the tab, a browser that starts a program and the window of B-108 need is **not** built: `design.md`, "Open questions for
  the owner".

## 1. The probe (CI on Windows)

- [ ] 1.1 `apps/kiosk/test/Hands.cs`: commands for the probe. `front` answers the process id of the foreground
      window; `allow` calls `AllowSetForegroundWindow(ASFW_ANY)`; `start <file> <args>` starts a program from the
      window that was clicked; `noactivate on|off` sets `WS_EX_NOACTIVATE` on its form. C# 5 only.
- [ ] 1.2 `scripts/smoke-front.mjs`, a step `smoke-front` of `scripts/verify-steps.mjs` after `smoke-kiosk`, with its
      rules: Windows and CI only, `--here` otherwise, a throwaway HOME. It opens a target window of another process,
      clicks into the window of `Hands`, and runs the rows P1 to P8 of decision 2, three times each. **It prints one
      table and fails for no row:** a "no" is a result. It fails only when it could not run. The commit message gives
      its cost in seconds. Verify: push, and read the table in the log of CI
- [ ] 1.3 Read `Interaction.vb` (`AppActivate`) on source.dot.net. Write the table of 1.2 and what that source does
      into the pull request, and into `design.md` under "What the probe said". Choose the call of the helper by the
      rule of decision 2. If only P2 works, say so at the top of the pull request: open question 3 is the owner's.

## 2. The contract

- [ ] 2.1 `packages/contracts/src/session-action.ts`: the body (`Action` with `session`), `SessionActed` with the
      outcomes and programs of decision 5, every field always present. Two routes in `routes.ts`, scope `control`.
      Samples in `packages/contracts/test/samples.ts`, one for each outcome. Tests: a body with one more field; an
      outcome and a program that are not in the list. `CONTRACT_VERSION` 11, `pnpm contracts`.
      Verify: `pnpm vitest run packages/contracts test/contracts`

## 3. The reader, in `packages/agents`

- [ ] 3.1 The folder of a session: `parseFile()` in `claude-file.ts` picks `cwd` as a text for this use alone; the
      reader of Claude Code reads the session file of a process again and gives its folder or null; `Sources` gets
      `folderOf(id)` and `processOf(id)` (PID, start time, and whether it is verified), by the way of
      `conversationOf()`. Nothing holds a folder. Tests: a session that has ended; a file without `cwd`; a file that
      cannot be read; two reads are two reads. Verify: `pnpm vitest run packages/agents`
- [ ] 3.2 `packages/agents/src/window.ts`, pure: what is written to the helper (two numbers), the pattern of its one
      line, and the words that it may say. Tests: every outcome and program; a line with a path, a second line, a
      word that is not in a list, and nothing at all are `failed`.
- [ ] 3.3 `packages/agents/src/node/window.ts`: the script, by the rules of `node/powershell.ts` (one plain line, no
      double quotes, the full path, `windowsHide`), and the start of one process that is ended at the limit. It does
      decision 1, asks with the call that 1.3 chose, and checks who has the focus. `packages/agents/AGENTS.md` gets
      its row and its rule. Its test is 6.1: it runs on Windows only.

## 4. The hub

- [ ] 4.1 `apps/hub/src/domain/folder.ts`, pure: whether a path may be opened, by decision 4, for Windows and for
      Linux. Tests: a drive letter; `\\server\share`, `\\?\`, `\\wsl$`; a relative path; a control character; a name
      with a space, a comma, `&`, `;`, `%` and a leading `-`.
- [ ] 4.2 `apps/hub/src/app/session-actions.ts`: one use case for both actions. Who may (`mayActOn()` in
      `domain/view.ts`: the rule of a conversation, and asked again before anything starts), `ended`, `busy`,
      `not-here`, the limit of 10 s, and the line for the log. The helper, the look at the disk and the start of a
      program are handed in. Tests with made-up ones: each outcome; a device elsewhere; `mctl`; an id that nobody has;
      a device that is removed while the helper waits; a helper that never answers.
- [ ] 4.3 `apps/hub/src/adapters/start.ts`: the file manager of this system and how it is started (decision 4):
      `explorer.exe` by the folder of Windows, with the path in quotes and `windowsVerbatimArguments`; `xdg-open` on
      Linux; detached, no shell, `windowsHide` false for this one, because its window is the point. Wire both routes
      in `api.ts`, `compose.ts` and `reading.ts`. A demo hub answers `demo` in `app/demo.ts`, and starts nothing.
- [ ] 4.4 `test/hub-session-actions.int.test.ts`, by the model of `test/hub-conversation.int.test.ts`: a real hub, a
      made-up session in a folder with a marked name, both actions. The mark is in no answer, no log, no file of the
      state folder and no message of the stream; the same key twice starts once; the audit has two records with two
      names. The file manager is a made-up program that the test names through an environment variable of the trial
      hub only. Verify: `pnpm vitest run test/hub-session-actions.int.test.ts`
- [ ] 4.5 `apps/hub/src/check.ts`: the trial runs both actions with a made-up helper and start. The words
      `session-window` and `session-folder` in the log. `apps/hub/AGENTS.md`: a rule for what these actions start and
      for the folder. Verify: `pnpm verify --only=smoke`, as far as it runs on Linux

## 5. The page

- [ ] 5.1 `apps/dashboard/src/hub/`: `Hub` gets `showSession()` and `openFolder()`, each with a new key for each
      call. `apps/dashboard/src/session/words.ts`: the names of the buttons by `surface`, and the sentence for each
      outcome and program, as decision 6 has them. Tests: every outcome has a sentence; only `shown` says "in front".
- [ ] 5.2 `session-view.ts` and `session.css`: the two buttons in the right column and in the head of the whole
      window; disabled while one waits, for an ended session and while the hub does not answer; the sentence in a
      live region. Sizes and colours from `packages/tokens`. The kitchen sink shows every sentence. Tests: two taps
      send one request; `OUTCOME_UNKNOWN`; the focus stays on the button.
- [ ] 5.3 `scripts/smoke-page-session.mjs` and one journey of `pnpm e2e`: a tap in the demo says "A demo starts
      nothing." `pnpm ui:shot`: look at the strip and the whole window, and put both pictures into the pull request.
      Verify: `pnpm build`, `node scripts/smoke-page.mjs`, `pnpm e2e`, `pnpm look`

## 6. The real thing, in CI on Windows

- [ ] 6.1 `scripts/smoke-front.mjs`, second half: the built hub, a made-up session whose process runs in a console
      that the script opened, a click elsewhere, then the action. **The script fails when the hub says `shown` and the
      window is not in front, or `behind` and it is.** Then the folder, with a space, a comma and an `&` in its name:
      a window of Explorer for it appears, and is closed. It prints the milliseconds of both.
- [ ] 6.2 `CHANGELOG.md`, `REVIEW.md` (a new thing that the hub starts: what a reviewer asks), and the steps of
      `design.md`, "What the owner checks on his Windows", in the pull request. `pnpm verify` as far as it runs here;
      CI decides the rest.
