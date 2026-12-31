# Tasks

A test comes first in each group, and is seen failing. `design.md` has the decision behind each task. Groups 1 to 5
need no answer of the owner. The rows of the table that a question can change are marked in 2.3. Group 6 shares no
file with the others.

## 1. The package

- [ ] 1.1 `packages/agents` as the workspace `@m-control/agents`, built like `packages/core`: `package.json`,
  `tsconfig.json`, `src/index.ts`, and it depends on `core` and `contracts` only
- [ ] 1.2 Its place in `pnpm build` (after core and contracts, before `mctl` and the hub), in `typecheck`, and in the
  aliases of `vitest.config.mts` and the `paths` of `tsconfig.json`
- [ ] 1.3 `packages/agents/AGENTS.md` with its `CLAUDE.md`, and the list of guides in the root `AGENTS.md`: what is in
  the package, that nothing in it writes to a session, and the rule for a source that can block the thread (decision 6)
- [ ] 1.4 `pnpm boundaries` passes with the first file in the folder; a test file that imports zod at run time fails it

## 2. Facts and the table

- [ ] 2.1 The types of a reading and of its facts (decision 2), with `null` for "cannot say" in each
- [ ] 2.2 The table as one pure function (decision 3). Test: every combination of the values gets exactly one row,
  and the row of the table, which the test has a second time as data
- [ ] 2.3 Rows 5 and 10 as the advice of questions 2 and 1 has them, each with a comment that names its question
- [ ] 2.4 `statusSince`, `lastStatus` and the number of open requests, with a test for each sentence of decision 3

## 3. Who a session is

- [ ] 3.1 The key of a session in its three forms, and the refusal of a reading with none (decision 5)
- [ ] 3.2 The id from the `hubId` and the key. Tests: the same after a second start, another one for another hub, for a
  reused PID and for another profile; valid as `Id` of the contract; no part of the key can be found in it

## 4. Sessions over time

- [ ] 4.1 The object that holds the sessions: it takes what one read of one source gave, and gives every session with
  what a tile shows. One reading decides (decision 4), with a test for each of its sentences
- [ ] 4.2 Unread: seen running and then over; not at the first look; not after a wait; ends with the next turn, with
  the end and with `markRead()` (decisions 2 and 7)
- [ ] 4.3 A failed read keeps everything; old after the time of the source; back with the next good reading; never
  `ended` or `idle` from a failed read (decision 6)
- [ ] 4.4 A session that a complete list does not have any more is `ended`; one of a list that is not complete gets no
  new reading; an `absent` source ends its sessions
- [ ] 4.5 `packages/agents/test/situations.ts`: the six situations and "two requests" as a table, run for the three
  kinds of source of decision 9

## 5. Sources, and the mutation tests

- [ ] 5.1 The runner of sources, with the clock and the timers handed in. Tests: a source that throws, one that never
  answers, one that answers after its limit, one whose old read is still open, and next to each a second source that
  is read as before
- [ ] 5.2 The state of a source: `ok`, `absent`, `failed` with since and a reason as a word. The fault goes to the
  function that was handed in, and no text of an error is in the state
- [ ] 5.3 A source without its two numbers is refused, with an error of core that says which are missing
- [ ] 5.4 The second Stryker config and its Vitest config; `pnpm mutation` runs both; the three first scores and the
  threshold in the config; `packages/agents/**` and the new files in `mutation.yml`; `test/mutation.int.test.ts` still
  passes. The commit message gives the time of the run in seconds and what it prevents

## 6. The contract

- [ ] 6.1 `openRequests` in `AgentSession`; the version of the contract; `pnpm contracts`; samples with 0, 2 and `null`
- [ ] 6.2 The made-up sessions of the hub have the field, and one has 2, in a scene that no approved picture shows.
  `pnpm look` and the smoke of the page pass unchanged

## 7. Documents

- [ ] 7.1 `docs/ROADMAP.md` §3 and §7.2, `CONTRIBUTING.md`, `CHANGELOG.md`, as "Documents" of the design lists them
- [ ] 7.2 `pnpm verify` passes, and `pnpm mutation` meets both thresholds
