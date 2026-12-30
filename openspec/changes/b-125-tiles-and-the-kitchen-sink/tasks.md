# Tasks

**Build in this order.** A test comes first in each group, and is seen failing. `design.md` has the decision behind each
task, its traps, and what the spike measured. Groups 1 to 7 hang on no question. Each question changes only the task
that names it. Group 8 is question 2 and is built last, or not at all.

## 1. The plan of the board, in the tokens

- [ ] 1.1 `packages/tokens/src/board.ts`: `boardPlan`, the grids of the three layouts and `TILE_MIN` as data. Tests: every
  row of the table in design 1, both sides of each smallest size, 0, 1, 8, 9, 20 and 21 sessions
- [ ] 1.2 The limits of the wait bar as data

## 2. What a tile says

- [ ] 2.1 `tileWords`: every status, inferred, each field that is null, the times at 59 s, 59 min, 9 h 59 and 2 d
- [ ] 2.2 The same while the hub does not answer: every status, `unknown` stays, a tile that was `stale` keeps its own
  time, no surface (question 4: the second line of a compact tile)
- [ ] 2.3 The short word, and the one of an inferred status (question 3)

## 3. The tile and the board

- [ ] 3.1 The tile with its styles as a file: large and compact, every look of `STATUSES`, the wait bar. No look of a control
- [ ] 3.2 The board: measures itself, follows `boardPlan`, scrolls, joins tiles of one project, asks for short words
  after a render (question 1: A is what `boardPlan` does)
- [ ] 3.3 One clock of a second; a tile changes the page only when a text changes, with a test that counts
- [ ] 3.4 More than 20 sessions: the last spot
- [ ] 3.5 The board in the place of `<mc-board-says>`; `boardWords` loses its second half; the arrow keys reach a tile

## 4. While the hub does not answer

- [ ] 4.1 The board stays while `isOld()`, with `heard()`; the sentence in `goneWords`
- [ ] 4.2 `smoke-page`: after `hub stop`, no tile has a surface, and they are back after `hub start`

## 5. Names

- [ ] 5.1 `fitName`: the middle of project and branch, only the start below 7 letters, and only when the name, its room
  or the font changed
- [ ] 5.2 The tooltip: mouse and focus, only what is cut, never after a touch, inside of the board, Esc

## 6. The kitchen sink and `pnpm look`

- [ ] 6.1 `#/kitchen-sink` with its stages, loaded when asked for
- [ ] 6.2 `pnpm look`: the second part on the built page; ends with 2 without a build, with a status that is missing, or
  when it does not find its planted mistakes. `look` behind `build` in `verify-steps.mjs`, with its test
- [ ] 6.3 `smoke-page`: `#/kitchen-sink` from the hub without a report; the demo with `day` and `twenty` in the windows
  of `WINDOWS`; 844 × 300 and 640 × 240 with no status and no time cut

## 7. What moves

- [ ] 7.1 A tile that starts to wait pulses three times, and not with reduced motion
- [ ] 7.2 The density by the number changes only after 10 seconds without a touch; by the window at once

## 8. The count in the lane (question 2, B)

- [ ] 8.1 The count and "read clearly", in `lane-calm`; nothing while the hub does not answer

## 9. Documents

- [ ] 9.1 `docs/design/README.md`, the two guides, `CHANGELOG.md`, as `design.md` lists them
- [ ] 9.2 Remove `pictures/` before the archive
