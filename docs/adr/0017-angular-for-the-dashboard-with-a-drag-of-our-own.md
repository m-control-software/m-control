# ADR-0017: Angular for the dashboard, with a drag of our own

**Status:** Proposed  
**Date:** 2026-12-27  
**Deciders:** Michał + Claude  
**Tags:** frontend, dashboard, dependencies

## Context

The dashboard (B-105) needs a frontend stack. D-05 leaned to Angular, partly because the owner
would review the code. He will not: an agent does. He has no preference and asked for the stack
that gives more **stability and flexibility**.

So B-103 built the same slice twice, in Angular 22 and in React 19: the strip of the approved
[design](../design/README.md), with lane, board, tiles and wait bar, and a drag that starts with a
long press. Both used the same CSS, demo data, board logic and 56 Playwright tests. The rules of
the comparison were committed before any code.

The code is deleted. It is in commit `a1c8035` of
[#43](https://github.com/m-control-software/m-control/pull/43), which `refs/pull/43/head` keeps.
The rules are there in `spike/CRITERIA.md`, and the full table is in the description of #43.

**Both stacks pass everything**, so the choice is about what comes after the first version:

| | Angular 22 | React 19 |
|---|---|---|
| Support | 24 months per major, [with dates](https://angular.dev/reference/releases) | No period stated. Security fixes [for all affected majors](https://react.dev/community/versioning-policy) |
| Majors in three years | 5. From v22 on, one a year | 1 |
| Their build and test tools | Come with it, and are updated with it | Ours to update: Vite had 3 majors, its React plugin 2, Testing Library 2 |
| Code of the slice on the previous major | Builds unchanged (21) | Builds unchanged (18) |
| Runtime packages below 1.0 | None | 6 of 11, all of the drag library, with one npm maintainer. `scheduler`, a part of React, is at 0.28 |
| Installed to build and test | 262 packages | 74 |
| Asks of the repo | TypeScript 6.0.x, and a test run of its own (`ng test`) | Nothing |
| Own code for the drag | 223 lines | About 165 lines, and the library |
| JavaScript, gzip | 61 kB | 107 kB |
| 20 tiles, 10 updates a second, CPU slowed 6 times | 0 to 1 long tasks | 8 to 11, with tiles memoised by hand |
| 13 planted template mistakes caught | 12 | 11 |

## Decision

**The dashboard is built in Angular: standalone components, signals, zoneless. Its drag is our own
code. The CDK drag-drop is not used.**

1. **Why Angular.** Framework, build, test runner and accessible primitives come from one source,
   on one schedule, with an end date for each version. With React only the rendering has that. The
   rest is chosen, updated and replaced piece by piece.
2. **The lead is small.** React has fewer majors and far fewer packages, and asks nothing of the
   repo. Who weighs that more than one source with dates should take React, and nothing in the
   spike speaks against it.
3. **Why not the CDK drag-drop**, which D-05 counted in favour of Angular. On its own, it failed
   17 of the 53 tests there were then. Ten of them have one cause that is quick to fix: the click
   after a mouse drag opens the session. The others need more: it lifts a tile only when the finger
   moves, follows a second finger, drops the tile when the system cancels the touch, goes on when
   the session has ended, and has no keyboard.
4. **The drag works on pointer events** and knows only spots, not sessions. `spot-drag.ts` in
   `a1c8035` is the start for B-212 and B-403, and `drag.spec.ts` its test.

## Consequences

### Positive
- ✅ One yearly upgrade covers the framework and its tools
- ✅ No runtime package below 1.0, and none with a single maintainer
- ✅ Every update of a session redraws one tile, with no memoisation to forget
- ✅ The owner knows Angular best, and can judge the code himself in an emergency. It was the
  tie-breaker, and was not needed.

### Negative
- ❌ At least one major every two years, or the support ends
- ❌ 262 packages at build time, 3.5 times as many as React needs
- ❌ TypeScript waits for Angular: 22.3 accepts only 6.0.x, while 7.1 is out. `typescript-eslint`
  has the same limit today, so this costs nothing yet.
- ❌ Component tests need Angular's compiler, so they do not run in the Vitest projects of the repo
- ❌ The drag is ours to maintain, on every browser and device
- ❌ A misspelled event name in a template, `(clik)="again()"`, is not reported. React reports it.

### Neutral
- ⚪ A widget named only by data and loaded when it is shown (B-403) took one small file in both
  stacks. In both, its settings are not type-checked.

## Alternatives Considered

### Option A: React 19 with Vite and `@dnd-kit/react`

**Pros:** one major in three years; 74 packages; tests run in the Vitest of the repo; no limit on
TypeScript. The library had only two gaps: the keyboard moved past the edge of the board, and the
drag went on after its session had ended.

**Cons:** the library is at 0.5, and [0.4](https://github.com/clauderic/dnd-kit/blob/main/packages/react/CHANGELOG.md)
broke its API in April 2026. Its stable predecessor, `@dnd-kit/core`, has had no release since
December 2024. An own drag, as in Angular, would remove this risk but not the other choices.

**Why rejected:** its stability ends at the rendering. This is the closer of the two alternatives.

shadcn/ui is code to copy, not a package. For a tile and a board it has nothing to add, so it was
not used. Later, dialogs and menus would come from it or from Base UI (1.0 since December 2025).

### Option B: Angular with the CDK drag-drop, repaired

**Pros:** less code of our own for the pointer.

**Cons:** the hold, the second finger, the cancelled touch, the click after a drag and the keyboard
all need code around it, and part of that has to hide events from the library.

**Why rejected:** more to understand than the 223 lines that replace it.

## Not measured

- The feel under a real finger, iOS, touch on Windows, the Xeneon and a screen reader. Touch was
  emulated, in one Chromium on Linux.
- An upgrade of a grown app. The slice is small and used no router, forms or HTTP.
- Angular Aria, Base UI and the React Compiler.

## Open Questions

- **swap or insert.** Both work in both stacks. With *swap*, two tiles trade places and nothing
  else moves, as the direction "Place" asks. With *insert*, all tiles between the two spots move by
  one, as in an ordinary sortable grid. The owner chooses after trying both with a finger: for
  sessions (B-212) and for widgets (B-403), which may differ.

## Related Decisions

- **Decides:** D-05 in [ROADMAP §5](../ROADMAP.md#5-decision-register), when accepted
- **Depends on:** [ADR-0015](0015-control-center-a-hub-with-clients-in-this-monorepo.md)
- **Related to:** [ADR-0008](0008-vitest.md): `ng test` runs on Vitest too
