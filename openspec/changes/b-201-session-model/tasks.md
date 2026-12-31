# Tasks

A test comes first in each group, and is seen failing. `design.md` has the decision behind each task.

**What hangs on the question of the owner:** only task 4.2, and only one of its rules. Every group can be built before
the answer. **Where a builder stops:** after group 6, with a draft that is not merged before the owner has answered.
No task changes the contract, the hub, the dashboard or `agent-status`.

| Group | Hangs on the question |
|---|---|
| 1, 2, 3, 5, 6 | no |
| 4 | only 4.2, which is built as advice d and marked |

## 1. The package

- [x] 1.1 `packages/agents` as the workspace `@m-control/agents`, built like `packages/core`: `package.json`,
  `tsconfig.json`, `src/index.ts`, and it depends on `core` and `contracts` only
- [x] 1.2 Its place in `pnpm build` (after core and contracts, before `mctl` and the hub), in `typecheck`, and in the
  aliases of `vitest.config.mts` and the `paths` of `tsconfig.json`
- [x] 1.3 `packages/agents/AGENTS.md` with its `CLAUDE.md`, and the list of guides in the root `AGENTS.md`: what is in
  the package, that nothing in it writes to a session, and the two limits of decision 6 as rules for a reader (one
  file read at a time; a child process for what can block). A line for them in `REVIEW.md`
- [x] 1.4 `pnpm boundaries` passes with the first file in the folder, and fails for a file in `src/` that imports zod
  (in `test/` it does not fail, and need not)

## 2. Facts and the table

- [x] 2.1 The types of a reading and of its facts (decision 2), with `null` for "cannot say" in each, and the entry
  "there, and not read"
- [x] 2.2 The table as one pure function (decision 3). Test: each of the 3,200 combinations gets exactly one row, and
  the row of the table, which the test has a second time as data
- [x] 2.3 `statusSince`, `lastStatus` and the number of open requests, with a test for each sentence of decision 3

## 3. Who a session is

- [x] 3.1 The key for `one` and `many`, in every row of the table of decision 5; "not enough" gives no session
- [x] 3.2 A key never gets weaker: a part that is missing joins, a part that contradicts makes another session
- [x] 3.3 The id from the `hubId` and the key. Tests: the same after a second start, another one for another hub, for a
  reused PID and for another profile; valid as `Id` of the contract; no part of the key can be found in it

## 4. Sessions over time

- [x] 4.1 The object that holds the sessions of one source: it takes what one read gave, and gives every session with
  what a tile shows and the number of its open requests
- [x] 4.2 Unread, as advice d of the question: only with `finished: true`; not at the first look; from a wait too; by a
  new `since` too; ends with the next turn and the end. **The one rule that the answer can change:** it is one function,
  with a comment that names the question
- [x] 4.3 `dialog`: a request of the kind `unknown` after a running turn, a `menu` otherwise and at the first look
- [x] 4.4 The end of a session: only `gone`, `replaced` or `ended` of the source; final; missing from the list, or an
  `absent` source, gives no new reading; over at the first look is not shown; a dismissed one does not come back while
  it is listed
- [x] 4.5 One entry that cannot be read: the others count; a known one keeps its state; a new one with a PID is
  `unknown`, and the session with the full key takes its place later
- [x] 4.6 Fresh and old, by two clocks (decision 6). Tests: a failed read keeps everything; old after the time of the
  source; back with the next good reading; the clock set back, set forward, and a machine that slept
- [x] 4.7 `packages/agents/test/situations.ts`: the six situations and "two requests" as a table, run for the three
  kinds of source of decision 9

## 5. Sources

- [ ] 5.1 The runner of sources, with both clocks and the timers handed in. Tests: a source that throws, one that
  never answers, one that answers after its limit, one whose old read is still open, and next to each a second source
  that is read as before
- [ ] 5.2 The state of a source: `ok`, `absent`, `failed` with since and a reason as a word. The fault goes to the
  function that was handed in, and no text of an error is in the state
- [ ] 5.3 Refused, with an error of core that says what to do: a source without its three numbers, and a second source
  for the same agent and profile

## 6. The mutation tests, and the documents

- [ ] 6.1 The second Stryker config and its Vitest config. `scripts/mutation.mjs` starts Stryker once for each config
  and stops at the first that fails; each run has its own report file. `test/mutation.int.test.ts` changes with it:
  each start with `run` and its config, SIGTERM during the first, and the throwaway home for both
- [ ] 6.2 The three first scores and the threshold in the config; `packages/agents/**` and the new files in
  `mutation.yml`, which uploads both reports. The commit message gives the time of the run in seconds and what it
  prevents
- [ ] 6.3 `docs/ROADMAP.md` §3 and §7.2, `CONTRIBUTING.md`, `CHANGELOG.md`, as "Documents" of the design lists them
- [ ] 6.4 `pnpm verify` passes, and `pnpm mutation` meets both thresholds
