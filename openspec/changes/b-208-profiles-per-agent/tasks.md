# Tasks

A test comes first in each task, and is seen failing. Each task leaves the branch green for the steps that it names.
`design.md` has the decision behind each task, and the tasks assume the advice of its five questions: **do not start
before the owner has answered them.** Merge `main` first, and take the next number of the contract.

Run one step with `pnpm verify --only=<step>`. What only Windows can show is in group 7.

## 1. The section of the config

- [ ] 1.1 `packages/core`: a function that loads the user config alone, with the checks of one file and no project
      config, exported through `index.ts`. Tests: it gives a top-level section that core does not know; a project
      config in the working folder changes nothing; no file, no JSON and another `configVersion` throw a
      `ConfigError` without a value of the file. Verify: `pnpm vitest run packages/core/test/config.test.ts`
- [ ] 1.2 `packages/agents/src/profiles.ts`, pure: the section `agents` to the profiles of each agent, with key,
      label and folder, or to what is wrong as agent, number of the entry and field. Tests: one for each rule and
      each scenario of the delta spec `config`; nothing of a value is in a message, with a marked text in every
      value; an unknown agent and an unknown field are left alone; `null` and a missing part count as not set.
      Verify: `pnpm vitest run packages/agents/test/profiles.test.ts`
- [ ] 1.3 The key in the same file: `default` for the usual folder, a digest of the absolute path otherwise. Tests
      with the Windows and the POSIX rules of `path`: `D:\x`, `d:/x` and `D:\x\` are one; two folders are two; the
      usual folder named by its path is `default`; no part of a path is in a key. Verify: the same command

## 2. One source for each profile

- [ ] 2.1 `claudeRegistry()` takes its name, its key and its label; a session that is told carries the label
      (`ObservedSession`). Tests: two registries with two keys are accepted by `Sources` and two with one are
      refused; the same PID and start time give two ids for two keys, and the same id for the same key and another
      label; the label is `null` without one. Verify: `pnpm vitest run packages/agents`
- [ ] 2.2 The line in front of the helper, in `start-times.ts`: questions wait for each other, and one waits at most
      2 s in all. Tests with a made-up program and clock: two askers at once both get their answers; a third asker
      behind a slow answer gets nothing after 2 s and no answer of another question; a helper that fails lets every
      asker go. The model test of the helper runs with three askers. Verify:
      `pnpm vitest run packages/agents/test/start-times.test.ts`
- [ ] 2.3 `index.ts`: the sources of Claude Code for the profiles that are handed in, with one view of the processes
      and one stop. Without profiles it is the source of today, with `CLAUDE_CONFIG_DIR`. Tests: each scenario of
      the delta spec `claude-sessions`; a folder that never answers leaves the others read once a second; a path on
      another computer is not read; the notices name a profile by its number and never by a path or a label. Verify:
      `pnpm vitest run packages/agents/test/claude-source.test.ts`
- [ ] 2.4 `pnpm mutation --only=agents` meets its threshold with the new files.

## 3. The contract

- [ ] 3.1 `packages/contracts`: `profile` of a session, in `SESSION_CONTENT`; the kind `config-not-used` of a
      notice; the version. Tests: the samples and the shapes; a session without the field is not valid. Then
      `pnpm contracts`. Verify: `pnpm vitest run packages/contracts test/contracts-schema.test.ts`
- [ ] 3.2 `apps/hub/src/domain/view.ts` needs no change, and a test says so: a device without `content` and a device
      elsewhere get `profile` as `null`. Verify: `pnpm vitest run apps/hub/test/view.test.ts`

## 4. The hub

- [ ] 4.1 `readRealSessions()` reads the user config, makes the sources of every profile and hands them to the one
      `Sources`. Tests: no file is today's hub; two profiles give sessions with their labels; a config that cannot
      be used gives the usual folder and is told. Verify: `pnpm vitest run apps/hub`
- [ ] 4.2 The notice: found at the start, in the log, in the answer to `status` on the channel, in `start` of a
      stream for `admin`. Tests: each of the three; a marked text in a path, a label and the broken part of the
      config is in none of them. Verify: the same command
- [ ] 4.3 The log: `claude-folder` for each profile with its source and one of the words `variable`, `home`,
      `config`, `network`. Test: the lines of a start with three profiles. Verify: the same command
- [ ] 4.4 `check.ts`: two made-up profiles, one with a label, through everything to a client; no config file is
      read. Tests: the trial fails when a second profile is refused, and passes in a home with a broken config.
      Verify: `pnpm vitest run apps/hub/test/check.test.ts`
- [ ] 4.5 `test/hub-sessions.int.test.ts`: a real hub with two folders in a throwaway home shows a session of each
      with its label, and the same ids after a restart with other labels. Verify: `pnpm verify --only=test-integration`

## 5. mctl

- [ ] 5.1 `doctor`: the list of the profiles, the failure, and the warnings of the delta spec `cli`. Tests: one for
      each scenario; a list that cannot be used names no value. Verify: `pnpm vitest run apps/mctl`
- [ ] 5.2 `hub start` and `hub status` say the notice. Test in `test/hub-commands.int.test.ts`. Verify:
      `pnpm verify --only=test-integration`

## 6. The page

- [ ] 6.1 `apps/dashboard/src/tile/words.ts` and `tile.ts`: the label on the first line of a large tile, and in what
      a screen reader is told. Tests: with and without a label; a compact tile shows none. Verify:
      `pnpm --filter @m-control/dashboard test`
- [ ] 6.2 The kitchen sink: a label of 24 characters next to the longest age, a tile without one, a compact tile.
      Then `pnpm build` and `pnpm look`. If the label cannot be cut well on the smallest large tile, lower the limit
      in 1.2 and in the delta spec `config`, and say so in the HANDOFF.
- [ ] 6.3 The text of the notice `config-not-used`, in `src/hub/words.ts`. Test next to the other notices.
- [ ] 6.4 One scene of the demo gets two labels. `pnpm ui:shot`, and look at the pictures. `pnpm e2e` and
      `node scripts/smoke-page.mjs` pass.

## 7. What only Windows shows

- [ ] 7.1 `test/hub-sessions.int.test.ts` on Windows: three profiles, one PowerShell below the hub, and every
      session verified. The commit says what the test costs there.
- [ ] 7.2 The steps for the owner of `design.md` go into the HANDOFF, with W2 and W5 as "not verified".

## 8. Documents and the end

- [ ] 8.1 The documents that `design.md` lists. `node scripts/measure-sessions.mjs` with three folders, for the
      HANDOFF.
- [ ] 8.2 `pnpm verify`. Archive the change with its specs synced. The HANDOFF.
