# Tasks

A test comes first in each group, and is seen failing. `design.md` has the decision behind each task. Written for the
answers 1 B, 2 C and 3 B; "If the owner answers otherwise" there says what changes.

## 1. The contract (answer 3 B)

- [x] 1.1 `StreamStart.startedAt`, `CONTRACT_VERSION` 5, `pnpm contracts`, a sample; the hub hands its start time to
  `EventStream`. Tests: the same in two connections, later after a new start

## 2. The stream and the board

- [ ] 2.1 `src/hub/board.ts`: snapshot, changed, gone for what is there and what is not; the cursor only with its message
- [ ] 2.2 `src/hub/stream.ts`: hello, five seconds for the first message, the version before the schema, the reason of
  every close code. `who-am-i.ts` and its test go
- [ ] 2.3 `src/hub/hub.ts`: the states, the pauses of decision 2, one socket at a time

## 3. Never calm

- [ ] 3.1 The watch: the health every 5 s, limited to 2 s; `silent` with the stream kept open; `live` again by an answer
- [ ] 3.2 The wake-ups, the 300 ms, and every time from the clock, with a clock that jumps

## 4. Loading again, and the sign-in

- [ ] 4.1 Once for another version and once for a message that is not valid; `unfit`; the key goes after a good start
- [ ] 4.2 The sign-in inside the lock; no limit on the trade; the `storage` event; the retry of an old credential.
  `visit.ts` and its test go

## 5. Notices, words and the components

- [ ] 5.1 Closed notices in `localStorage` with `startedAt`; in memory when the storage is off
- [ ] 5.2 `src/hub/words.ts` with every sentence of decision 8; `wordsFor` leaves `app.ts`
- [ ] 5.3 `<mc-hub-gone>`, `<mc-notices>` and `<mc-board-says>`, each with its CSS file; touch, mouse, keyboard; the
  focus
- [ ] 5.4 The three components in the places of the shell of B-124, and `Hub` in place of `VISIT`, as decision 7 says

## 6. With a real hub and a real browser

- [ ] 6.1 `scripts/smoke-page-stream.mjs`, called from `smoke-page.mjs`, on a port that stays: counts, stopped, killed,
  frozen (not on Windows), replaced, the notice and its closing, two tabs
- [ ] 6.2 The hidden and the frozen tab over a bare CDP connection
- [ ] 6.3 The seconds that the step takes now, in the commit message

## 7. Documents

- [ ] 7.1 `docs/design/README.md`: the two sections; `apps/dashboard/AGENTS.md`; `CHANGELOG.md`
- [ ] 7.2 The line for O-15 in the pull request: close the lid for a minute
