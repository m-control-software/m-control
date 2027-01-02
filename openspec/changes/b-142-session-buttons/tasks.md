# Tasks

For one implementer, in this order, about two hours. `design.md` has the decision behind each task.

- **Before you start:** merge the branch of B-211, which has `origin/main` with part 2 of B-108 by then.
- A test comes first in each task, and is seen failing. Run one step with `pnpm verify --only=<step>`.
- No task changes the store, `mctl`, the config, the statuses, `apps/kiosk/` or the helper for start times.
- What only Windows can show is task 5.1, and CI is the only place that runs it. Push it early.
- At the end, note in the pull request how long `Windows, checks` took. Above 520 s, tell the orchestrator.

## 1. The probe leaves, and the contract comes

- [ ] 1.1 Take what the helpers need from `probe/front.mjs` (the walk over the parents, the window pattern with the
      state that the window has, the question which window has the focus, the check of a folder). Then remove
      `probe/` and `.github/workflows/b142-probe.yml` from the branch, in one commit of their own.
- [ ] 1.2 `packages/contracts/src/session-action.ts`: the body (`Action` with `session`), `SessionActed` with the
      outcomes and programs of decision 5, every field always present. Two routes in `routes.ts`, scope `control`.
      Samples in `packages/contracts/test/samples.ts`, one for each outcome. Tests: a body with one more field; an
      outcome and a program that are not in the list. `CONTRACT_VERSION` one up, `pnpm contracts`.
      Verify: `pnpm vitest run packages/contracts test/contracts`

## 2. The reader, in `packages/agents`

- [ ] 2.1 The folder of a session: `parseFile()` in `claude-file.ts` picks `cwd` as a text for this use alone; the
      reader of Claude Code reads the session file of a process again and gives its folder or null; `Sources` gets
      `folderOf(id)` and `processOf(id)` (PID, start time, whether it is verified), by the way of `conversationOf()`.
      Nothing holds a folder. Tests: a session that has ended; a file without `cwd`; a file that cannot be read; two
      reads are two reads. Verify: `pnpm vitest run packages/agents`
- [ ] 2.2 `packages/agents/src/window.ts`, pure: what is written to the helper (two numbers, or one line with a
      folder), the pattern of its one line, and the words that it may say. Tests: every outcome and program; a line
      with a path, a second line, a word that is not in a list, and nothing at all are `failed`; a folder with a
      line break is never written.
- [ ] 2.3 `packages/agents/src/node/window.ts`: the two scripts, by the rules of `node/powershell.ts` (one plain
      line, no double quotes, the full path, `windowsHide`), and the start of one process that is ended at the
      limit. The first does decisions 1 and 2. The second does decision 4, steps 1 to 5. **The folder is read from
      the input, never put on the command line.** `packages/agents/AGENTS.md` gets its row and its rules, with the
      key that Windows sends inside the call. Its test is 5.1.

## 3. The hub

- [ ] 3.1 `apps/hub/src/app/session-actions.ts`: one use case for both actions. Who may (`mayActOn()` in
      `domain/view.ts`: the rule of a conversation, asked again before the helper starts), `ended`, `busy`,
      `not-here` on a system that is not Windows, what the hub refuses of a folder as text, the limit of 10 s, and
      the line for the log. The helper is handed in. Tests with a made-up one: each outcome; a device elsewhere; an
      id that nobody has; a device that is removed while the helper waits; a helper that never answers; a relative
      path and one with a control character reach no helper.
- [ ] 3.2 Wire both routes in `api.ts`, `compose.ts` and `reading.ts`. A demo hub answers `demo` in `app/demo.ts`.
      `check.ts`: the trial runs both actions with a made-up helper. The words `session-window` and `session-folder`
      in the log. `apps/hub/AGENTS.md`: a rule for what these actions start, and for the folder.
- [ ] 3.3 `test/hub-session-actions.int.test.ts`, by the model of `test/hub-conversation.int.test.ts`: a real hub, a
      made-up session in a folder with a marked name, both actions, and a helper that the trial hub is handed. The
      mark is in no answer, no log, no file of the state folder and no message of the stream; the same key twice
      starts one helper; the audit has two records with two names; `mctl` gets `NOT_ALLOWED`.
      Verify: `pnpm vitest run test/hub-session-actions.int.test.ts`, `pnpm verify --only=smoke` as far as it runs

## 4. The page

- [ ] 4.1 `apps/dashboard/src/hub/`: `Hub` gets `showSession()` and `openFolder()`, each with a new key for each
      call. `apps/dashboard/src/session/words.ts`: the names of the buttons by `surface`, and the sentence for each
      outcome and program, as decision 6 has them. Tests: every outcome has a sentence; only `shown` says "in front".
- [ ] 4.2 `session-view.ts` and `session.css`: the two buttons in the right column and in the head of the whole
      window; disabled while one waits, for an ended session and while the hub does not answer; the sentence in a
      live region. Sizes and colours from `packages/tokens`. The kitchen sink shows every sentence. Tests: two taps
      send one request; `OUTCOME_UNKNOWN`; the focus stays on the button.
- [ ] 4.3 `scripts/smoke-page-session.mjs` and one journey of `pnpm e2e`: a tap in the demo says "A demo starts
      nothing." `pnpm ui:shot`: look at the strip and the whole window, and put both pictures into the pull request.
      Verify: `pnpm build`, `node scripts/smoke-page.mjs`, `pnpm e2e`, `pnpm look`

## 5. The real thing, in CI on Windows

- [ ] 5.1 `scripts/smoke-front.mjs`, a step `smoke-front` of `scripts/verify-steps.mjs` after `smoke-kiosk`, with its
      rules: Windows and CI only, `--here` otherwise, a throwaway HOME, about 20 s. The built hub, a made-up session
      whose process runs in a console that the script opened, a real click elsewhere (`apps/kiosk/test/Hands.cs`,
      which gets a command that names the window in front), then the action. **It fails when the hub says `shown` and
      that window is not in front, or `behind` and it is.** Then the folder, with a space, a comma and an `&` in
      its name: the same comparison, and the window is closed. A file in place of the folder and a mapped letter
      give `no-folder` and `not-local`, and no new window. It prints the milliseconds. The commit message gives its
      cost in seconds and the failure that it prevents.
- [ ] 5.2 `CHANGELOG.md`, which names the window pattern and the key 0xB9 that Windows sends inside it. `REVIEW.md`:
      what a reviewer asks of a thing that the hub starts. The steps of `design.md`, "What the owner checks on his
      Windows", and the open question, in the pull request. `pnpm verify` as far as it runs here; CI decides the rest.
