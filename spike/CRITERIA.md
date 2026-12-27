# B-103: how the two stacks are judged

Written and committed before any code of the spike, on 2026-12-27. A change after that is a
commit of its own that says why.

**The slice:** lane, board, tiles and wait bar of the strip, with drag-to-reorder. Angular and
React use the same CSS, demo data, board logic and Playwright suite. Only the components and the
drag differ.

## Expected behaviour

- **Tap or click** opens the session (a stub that names it). Enter does the same.
- **Touch:** a hold of 350 ms on a tile lifts it, also when the finger does not move. The target
  spot is highlighted while the finger moves. Letting go drops it.
- **Mouse:** a move of 5 px with the button down lifts it. A hold is a touch habit.
- **Keyboard:** Space lifts, arrows choose the target, Space or Enter drops, Esc puts it back.
- **swap:** the tile and what is in the target spot, also nothing, trade places.
- **insert:** the tile takes the target spot, and those between the two spots move by one.

## Part 1: pass or fail, for each stack

"Test" means the shared Playwright suite, in the Chromium of the cloud image. Touch goes through
CDP `Input.dispatchTouchEvent`.

| # | Criterion | Passes when |
|---|-----------|-------------|
| P1 | Looks like the mockup | At 2560×720, 2048×576 and 1707×480, dark and light, with 8 large, 12 (all ten statuses) and 20 compact tiles, at most 0.1 % of the pixels differ from `docs/design/mockup.html` in the same browser, with motion off |
| P2 | Drag within a row and between rows, swap and insert, by touch | The order after the drop is the expected one. The tile is lifted before the finger moves. The target spot is highlighted |
| P3 | A tap never drags, a drag never taps | A tap opens and changes no order. A drag, also one that ends where it began, opens nothing |
| P4 | A move before the hold is over | No drag, no tap, same order |
| P5 | A second finger during a drag | It moves, drops, opens and lifts nothing. The drag goes on with the first finger |
| P6 | `touchcancel` | The tile goes back, nothing opens, and the next drag works |
| P7 | A drop outside the board | The tile goes back, nothing opens |
| P8 | A session changes, appears or ends during the drag | The drag goes on and the drop is right. When the dragged session itself ends, the drag ends, and the next one works |
| P9 | Mouse | P2, P3 and P7 with the mouse |
| P10 | Keyboard | Both behaviours. Focus is on the moved tile after the drop and after Esc. Lift, each move, drop and cancel are announced in a live region |
| P11 | 20 tiles, one update every 100 ms, CPU slowed 6× | 20 of 20 taps open the right session, 10 of 10 touch drags land right. Frame times (median, p95) and long tasks are recorded, with no limit set |
| P12 | A long press opens no browser menu and selects no text | `contextmenu` is prevented, the selection stays empty |
| P13 | Fits the repo | A component test in Vitest 4, a production build, `pnpm typecheck`, `lint` and `boundaries` pass, with install scripts blocked, the 7-day rule kept and `pnpm audit` clean. A rule that had to be changed is listed |

When a library fails one of these, own code may fill the gap. It counts under W2.

## Part 2: to weigh, in this order

1. **W1 Stability:** support policy and its length; breaking majors in the last three years and
   what an upgrade took, from the official changelogs and guides; number of direct and total
   packages; how many needed ones are below 1.0 or have one maintainer; how much is first party.
2. **W2 Flexibility:** a widget chosen at run time from a registry and loaded lazily; a drag
   behaviour that the library does not offer; what the stack forces on the repo (TypeScript
   version, build tool, lint); lines of own code for the drag, without blank lines and comments.
3. **W3 Writing and checking by agents:** types that catch a mistake in a template, tried with
   the same mistakes in both; one obvious way to do a thing. The second half is judgment.
4. **W4 A tie goes to Angular:** the owner knows it best and can judge the code himself in an
   emergency.

A stack that fails a criterion of part 1, also with own code, is out. Otherwise part 2 decides,
and a later point counts only when the earlier ones do not separate the two.

## What this cannot show

The feel of a drag under a real finger, iOS, Windows touch, the Xeneon, screen readers.
