# Tasks

A test comes first in each task, and is seen failing. Each task leaves the branch green for the steps that it names.
`design.md` has the decision behind each task, and group 5 assumes advice A of its question: **do not start before the
owner has answered it.** Merge `main` first, and take the next number of the contract.

Run one step with `pnpm verify --only=<step>`. What only Windows can show is in group 6.

## 1. The section of the config

- [ ] 1.1 `packages/core`: a function that gives the user config alone when it is a JSON object with `configVersion` 1,
      exported through `index.ts`. It judges no section. Tests: it gives a top-level section that core does not know,
      also with a wrong `paths` or `runtimes`; a project config in the working folder changes nothing, and neither does
      the home folder as the working folder; no file is told apart from one that cannot be used; no JSON and another
      `configVersion` throw a `ConfigError` without a value of the file. Verify:
      `pnpm vitest run packages/core/test/config.test.ts`
- [ ] 1.2 `packages/agents/src/profiles.ts`, pure: the list of one agent to its profiles, with key, label and folder,
      or to what is wrong as agent, number of the entry and field. Tests: one for each rule and each scenario of the
      delta spec `config`; nothing of a value is in a message, with a marked text in every value; what is not known is
      told for `doctor` by its place. Verify: `pnpm vitest run packages/agents/test/profiles.test.ts`
- [ ] 1.3 The key in the same file: `default` for the usual folder, a digest of the absolute path otherwise. Tests
      with the Windows and the POSIX rules of `path`: `D:\x`, `d:/x` and `D:\x\` are one; two folders are two; the
      usual folder named by its path is `default`; `/d/x`, `\x`, `D:x`, `\\server\x` and `\\?\D:\x` break the list on
      Windows; no part of a path is in a key. Verify: the same command

## 2. One source for each profile

- [ ] 2.1 `claudeRegistry()` takes its name, its key and its label; a session that is told carries the label
      (`ObservedSession`). Tests: two registries with two keys are accepted by `Sources` and two with one are
      refused; the same PID and start time give two ids for two keys, and the same id for the same key and another
      label; the label is `null` without one. Verify: `pnpm vitest run packages/agents`
- [ ] 2.2 The line in front of the helper, in `start-times.ts`. Tests with a made-up program and clock: two askers at
      once both get their answers; a third asker behind a slow answer gets nothing after 2 s, no answer of another
      question, and is not asked for later; nobody waits while the helper owes its first answer; a helper that fails
      lets every asker go. The model test of the helper runs with three askers. Verify:
      `pnpm vitest run packages/agents/test/start-times.test.ts`
- [ ] 2.3 `index.ts`: the sources of Claude Code for the profiles that are handed in, with one view of the processes
      and one stop. Without profiles it is the source of today, with `CLAUDE_CONFIG_DIR`. Tests: each scenario of
      the delta spec `claude-sessions`; a folder that never answers leaves the others read once a second; the notices
      name a profile by its number and never by a path or a label. Verify:
      `pnpm vitest run packages/agents/test/claude-source.test.ts`
- [ ] 2.4 `pnpm mutation --only=agents` meets its threshold with the new files.

## 3. The contract and the hub

- [ ] 3.1 `packages/contracts`: `profile` of a session, in `SESSION_CONTENT`, and in the words of `sensitivity`; the
      kind `config-not-used` of a notice; the version. Tests: the samples and the shapes; a session without the field
      is not valid. Then `pnpm contracts`. Verify: `pnpm vitest run packages/contracts test/contracts-schema.test.ts`
- [ ] 3.2 `apps/hub/src/domain/view.ts` needs no change, and a test says so: `profile` is `null` without `content`,
      and elsewhere unless the session is `full`. Verify: `pnpm vitest run apps/hub/test/view.test.ts`
- [ ] 3.3 `readRealSessions()` reads the user config, makes the sources of every profile and hands them to the one
      `Sources`. Tests: no file is today's hub; two profiles give sessions with their labels; a config that cannot
      be used is today's hub and is told. Verify: `pnpm vitest run apps/hub`
- [ ] 3.4 The notice: found at the start, in the log, in the answer to `status` on the channel, in `start` of a
      stream for `admin`. Tests: each of the three; a marked text in a path, a label and the broken part of the
      config is in none of them. Verify: the same command
- [ ] 3.5 The log: `claude-folder` for each profile with its source and one of the words `variable`, `home`, `config`,
      `network`, the last one only for a variable. Test: the lines of a start with three profiles. Verify: the same
      command
- [ ] 3.6 `check.ts`: the made-up session files get a label, and the trial fails when it does not reach the client. No
      config file is read. Verify: `pnpm vitest run apps/hub/test/check.test.ts`
- [ ] 3.7 `test/hub-sessions.int.test.ts`: a real hub with two folders in a throwaway home shows a session of each
      with its label, and the same ids after a restart with other labels. Verify: `pnpm verify --only=test-integration`

## 4. mctl

- [ ] 4.1 `doctor`: the list of the profiles, the failure, and the warnings of the delta spec `cli`. Tests: one for
      each scenario; with a marked text in every label, path and unknown name, none is in the output. Verify:
      `pnpm vitest run apps/mctl`
- [ ] 4.2 `hub start` and `hub status` say the notice, and say nothing for a hub whose answer has no such field. Test in
      `test/hub-commands.int.test.ts`. Verify: `pnpm verify --only=test-integration`

## 5. The page

- [ ] 5.1 `apps/dashboard/src/tile/words.ts` and `tile.ts`: the label in the line of the title, and in what a screen
      reader is told. Tests: a label, a title, both and none, on a large and a compact tile; a compact tile while the
      hub does not answer. Verify: `pnpm --filter @m-control/dashboard test`
- [ ] 5.2 The kitchen sink: a long label with a long title, and a label alone. Then `pnpm build` and `pnpm look`.
- [ ] 5.3 The text of the notice `config-not-used`, in `src/hub/words.ts`. Test next to the other notices.
- [ ] 5.4 One scene of the demo gets two labels. `pnpm ui:shot`, and look at the pictures. `pnpm e2e` and
      `node scripts/smoke-page.mjs` pass.

## 6. What only Windows shows

- [ ] 6.1 `test/hub-sessions.int.test.ts` on Windows: three profiles, one PowerShell below the hub, and every
      session verified. The commit says what the test costs there.
- [ ] 6.2 The steps for the owner of `design.md` go into the HANDOFF, with W2, W5 and W6 as "not verified".

## 7. Documents and the end

- [ ] 7.1 The documents that `design.md` lists. `node scripts/measure-sessions.mjs` with three folders, for the
      HANDOFF.
- [ ] 7.2 `pnpm verify`. Archive the change with its specs synced. The HANDOFF.
