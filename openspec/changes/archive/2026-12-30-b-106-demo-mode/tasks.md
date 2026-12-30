# Tasks

A test comes first in each group, and is seen failing. `design.md` has the decision behind each task, and its traps.
Groups 1 to 5 touch nothing in `apps/dashboard`. Group 6 starts when B-123 and B-124 are merged, and the pull request
is merged only with it. If the owner chooses otherwise in questions 1 to 4, the proposal is updated first.

## 1. The place

- [x] 1.1 Check 29642 and 29643 against the list of IANA and the reserved ranges of Windows, as B-104 did; take the
  next free pair otherwise, here and in the specs
- [x] 1.2 `packages/core/src/hub-place.ts`: `demo` for `hubStateDir()` and `hubPort()`, with `M_CONTROL_DEMO_PORT`.
  Unit tests for each row of the table in decision 1, and that `M_CONTROL_HUB_PORT` is not read
- [x] 1.3 `HubStatus.demo`, and `showDemo()` in `hub-channel.ts`, which asks only a proven hub that says `demo`

## 2. The hub

- [x] 2.1 `apps/hub/src/app/demo.ts` and `demo-scenes.ts`: `frameOf()` and `show()`, the six scenes. Unit tests: fixed
  ids and order, the times of a frame for a given `at`, a status that did not change keeps its `statusSince` between
  played frames, `every-status` against `SessionStatus.options`, every frame passes `AgentSession`
- [x] 2.2 `index.ts` reads `--demo[=<scene>]`; `runHub()` takes `demo`: the mark and the two refusals after the lock,
  `demo` in the status and in `started`, the scene after `running`, the play
- [x] 2.3 The command `demo` on the channel, only in a demo hub; a command with `frame` or `at` stops the play
- [x] 2.4 The message for a port in use names the variable of this hub
- [x] 2.5 `check.ts` puts every frame of every scene on its board; `check.test.ts` with a scene that is wrong
- [x] 2.6 `test/hub-demo.int.test.ts`, real processes: every "tried" row of "What must never happen", the scenarios
  of the spec `hub`, and "now this session waits" without a pause in the test

## 3. The contract

- [x] 3.1 `StreamStart.demo`, `CONTRACT_VERSION` 6, `pnpm contracts`; `compose()` and `EventStream` get the value; the
  tests of the stream that build a `start`
- [x] 3.2 `adapters/page.ts`: `%M_CONTROL_DEMO%` becomes `yes` or `no`; `page.test.ts`

## 4. mctl

- [x] 4.1 `--demo` and `--demo=<scene>` in `runHub()` of `commands/hub.ts`; the hub is started with it, and with the
  state folder of the real hub in its environment (trap 1)
- [x] 4.2 `start --demo` refuses a hub without `demo` in its place, and the other way round; with a scene it calls
  `showDemo()`
- [x] 4.3 `status`: the first line for a demo, and the line about a demo that runs too, with its limit
- [x] 4.4 The usage text; `test/hub-commands.int.test.ts` for each scenario of the spec `cli`; `pnpm smoke` starts and
  stops a demo next to its hub

## 5. Documents

- [x] 5.1 The documents of `design.md`, "Documents"; `CHANGELOG.md`

## 6. The page (after B-123 and B-124)

- [x] 6.1 Read the designs of B-123 and B-124 as merged, and correct the table "The page, and the order" if a file has
  another name
- [x] 6.2 The meta tag, `isDemoPage()`, `demo` from the stream; unit tests: `start.demo` wins, the page keeps it while
  the hub does not answer
- [x] 6.3 The label and the mark in the shell, as the owner chose in question 1; the commands with `--demo`
- [x] 6.4 `scripts/smoke-page-demo.mjs`, a demo hub: the label before and after the sign-in, in each layout and in
  844 × 300, a clean console; none on the page of the real hub
- [x] 6.5 `pnpm verify`; archive the change with its specs
