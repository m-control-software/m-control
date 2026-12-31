# Tasks

**Build in this order.** A test comes first in each group, and is seen failing. `design.md` has the decision behind each
task, its traps, and what was measured. Groups 1 to 7 hang on no question: each question changes only the task that
names it. Group 8 is questions 2 and 6 and is built last, or not at all. The answers are in `design.md`.

## 1. The plan of the board, in the tokens

- [x] 1.1 `packages/tokens/src/board.ts`: `boardPlan`, the grids of the three layouts and `TILE_MIN` as data. Tests: the
  table of design 1; 8 sessions at 2560 × 720 (large, 4 columns), 1920 × 900, 1720 × 800 and 1100 × 800 (large, fewer
  columns), 844 × 300 (compact); both sides of each smallest size; 0, 1, 8, 9, 20 and 21 sessions; that
  `TILE_MIN.large.width` is at most 67
- [x] 1.2 The limits of the wait bar as data

## 2. What a tile says

- [x] 2.1 `tileWords`: every status, inferred with each `statusSource`, each field that is null, a place that is not
  known, the times at 0 s, 59 s, 59 min, 9 h 59 and 2 d
- [x] 2.2 The same while the hub does not answer: every status, `unknown` stays, the time of the hub on every tile
  (question 5), an inferred last status, no surface (question 4: the second line of a compact tile)
- [x] 2.3 The three short forms, and the one of an inferred status (question 3)

## 3. The tile and the board

- [x] 3.1 The tile with its styles as a file: large and compact, every look of `STATUSES`, the wait bar, `role="group"`
  with its label. No look of a control
- [x] 3.2 The board: measures its `clientWidth`, follows `boardPlan`, scrolls with a stable gutter, joins tiles of one
  project, asks for the short forms after a render (question 1: A is what `boardPlan` does)
- [x] 3.3 One clock of a second; a compact tile changes nothing on the page for a reading that changes no word, with a
  test that counts
- [x] 3.4 More than 20 sessions: the last spot, and how many of the hidden ones wait
- [x] 3.5 The board in the place of `<mc-board-says>`, for `live` and `silent` only; `boardWords` loses its sentences
  about sessions; the arrow keys reach a tile

## 4. While the hub does not answer

- [x] 4.1 The board stays while `silent`, with `heard()`; the sentence in `goneWords`
- [x] 4.2 `smoke-page`: after `hub stop`, no tile has a surface, and they are back after `hub start`

## 5. Names

- [x] 5.1 `fitName`: the middle of project and branch, whole letters, only the start below 7; run by a `ResizeObserver`
  on the names, and never by a reading. Tests: a time that grows next to a name; a name of emoji
- [x] 5.2 The tooltip: mouse (`pointerType`), keyboard (`:focus-visible`), never after a tap, only what is cut, inside of
  the board, Esc, placed anew after a scroll

## 6. The kitchen sink and `pnpm look`

- [x] 6.1 `#/kitchen-sink` with the stages of design 6, and its sentence on top
- [x] 6.2 `pnpm look`: the second part on the built page; ends with 2 without a build, with a status that is missing, or
  when it does not find its planted mistakes. `look` behind `build` in `verify-steps.mjs`, with its test
- [x] 6.3 Find `TILE_MIN` and the short forms with the stages, in every font. Nothing is cut, and no tile on the strip
  gets narrower for it
- [x] 6.4 `smoke-page`: `#/kitchen-sink` from the hub without a report, with its sentence; `twenty` in every window,
  with `findProblems` on the board alone at three places of its scrolling (design 7)

## 7. What moves

- [x] 7.1 A tile that starts to wait pulses three times, and not with reduced motion
- [x] 7.2 The kind of tile changes with the number only after 10 seconds without a touch, and the board scrolls until
  then; with the window at once

## 8. The top of the lane (question 2, B; question 6, B)

- [x] 8.1 In `lane-top`, as an `h2`: the count and "read clearly"; "Nothing needs you" with the names; "Can't tell";
  nothing while the hub does not answer. Its cases in the kitchen sink
- [x] 8.2 "These sessions are made up." on the page of a demo

## 9. Documents

- [x] 9.1 `docs/design/README.md`, the two guides, `CHANGELOG.md`, as `design.md` lists them
- [x] 9.2 Remove `pictures/` and `built/` before the archive, after the answers of the owner

## 10. After the verdict on ccda4b6

- [x] 10.1 One clock for the page: the lane and the tiles say the same time
- [x] 10.2 The tooltip stays in the window, or scrolls
- [x] 10.3 The focus of a tile whose session goes
- [x] 10.4 "Made up, to look at" stays in view
- [x] 10.5 Questions 8 and 9, the sizes and the seconds in `design.md`
- [x] 10.6 The board of a new window in its first frame, also when Chrome tells its size later

## 11. After the owner's answers

- [x] 11.1 A tile that was not read before the hub went silent keeps its own, older time, and a reading its own age (answer 5)
- [x] 11.2 The clock of the page is read with every message
- [x] 11.3 `docs/design/README.md` says what is decided
