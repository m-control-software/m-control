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
long press. They share the CSS, demo data, board logic and Playwright suite. The rules of the
comparison were committed before any code.

The code is deleted. It is in commit `285ef40` of
[#43](https://github.com/m-control-software/m-control/pull/43), which `refs/pull/43/head` keeps.
The rules are there in `spike/CRITERIA.md`, and the full table is in the description of #43.

No stack fails a criterion for good, but each needed code of ours for the drag. The verification
found faults in it that the first suite had missed. They are fixed, each with a test. React is there
twice, with a library and with the drag of the Angular one, because the library is a choice and not
a property of React:

| | Angular 22, own drag | React 19, own drag | React 19, dnd-kit |
|---|---|---|---|
| Support | 24 months per major, [with dates](https://angular.dev/reference/releases) | No period stated. Security fixes [for all affected majors](https://react.dev/community/versioning-policy) | the same |
| Majors in three years | 5. From v22 on, one a year | 1 | 1, and the library is at 0.5 |
| Their build and test tools | Come with it, and are updated with it | Ours to update: Vite had 3 majors, its React plugin 2, Testing Library 2 | the same |
| The slice on the previous major | Builds unchanged (21) | Builds, with one type to change (18) | Builds unchanged (18) |
| Runtime packages below 1.0 | None | `scheduler`, a part of React | 6 of the library, with one npm maintainer, and `scheduler` |
| Installed to build and test, with Vitest | 288 packages | 95 | 103 |
| Asks of the repo | TypeScript 6.0.x, and a test run of its own (`ng test`) | Nothing | Nothing |
| Own code for the drag | 233 lines | 248 lines | About 150 lines |
| JavaScript, gzip | 61 kB | 75 kB | 106 kB |
| Long tasks: 20 tiles, 10 updates a second, CPU slowed 6 times, 8 runs | 0 or 1 | 0 to 2 | 6 to 11 |
| 13 planted template mistakes caught | 12 | 11 | 11 |

## Decision

**Open again since the verification: Angular or React.** The first version of this ADR proposed
Angular, and compared it with React plus a library. Against React with the same drag, that lead is
gone. By the criteria, in their order:

1. **Stability does not separate them.** For Angular: support with dates, and one source for
   framework, build, test runner and primitives. For React: 1 major against 5, and a third of the
   packages. Below 1.0 or with one maintainer, neither needs anything that matters.
2. **Flexibility goes to React, by one point of four.** A widget loaded by name, a drag that no
   library offers and the amount of own code come out the same. Only Angular asks something of the
   repo. Today that costs little: `typescript-eslint` has the same limit on TypeScript.
3. **Agents: about even.** Angular catches one mistake more, and needs no memoisation by hand.
4. **The tie rule** gives a tie to Angular, because the owner knows it best. It applies only if
   point 2 is called too small to count.

So the rules, read strictly, give **React, narrowly**. If point 2 counts as a tie, they give
**Angular, by the tie rule**.

**Settled in both cases:** the drag is our own, on pointer events, and knows only spots, not
sessions. The CDK drag-drop, which D-05 counted in favour of Angular, is not used. On its own, it
failed 17 of the 53 tests there were then. Ten have one cause that is quick to fix: the click after a
mouse drag opens the session. The others need more: it lifts a tile only when the finger moves,
follows a second finger, drops the tile when the system cancels the touch, goes on when the session
has ended, and has no keyboard. `spot-drag.ts` in `285ef40`, one per stack, is the start for B-212
and B-403, and `drag.spec.ts` its test.

## Consequences

### With Angular
- ✅ One yearly upgrade covers the framework and its tools
- ✅ An update of a session redraws one tile, with no memoisation to forget
- ✅ The owner can judge the code himself in an emergency
- ❌ At least one major every two years, or the support ends
- ❌ TypeScript waits for Angular: 22.3 accepts only 6.0.x, while 7.1 is out
- ❌ Component tests need Angular's compiler, so they do not run in the Vitest projects of the repo
- ❌ A misspelled event name in a template, `(clik)="again()"`, is not reported

### With React
- ✅ Three runtime packages, and one major in three years
- ✅ Tests run in the Vitest of the repo, and TypeScript is free
- ❌ Build tool, test helpers, dialogs and menus are chosen and updated one by one
- ❌ A tile without `memo` redraws with every update of any session, and nothing reports it
- ❌ No promise of how long a major is supported

### With both
- ❌ The drag is ours to maintain, on every browser and device

### Neutral
- ⚪ A widget named only by data and loaded when it is shown (B-403) took one small file in both
  stacks. In both, its settings are not type-checked.

## Alternatives Considered

### Option A: React with `@dnd-kit/react` for the drag

**Pros:** announcements and a drop animation come with it, and it lifts a tile on a hold by itself.

**Cons:** the library is at 0.5, and [0.4](https://github.com/clauderic/dnd-kit/blob/main/packages/react/CHANGELOG.md)
broke its API in April 2026. Its stable predecessor, `@dnd-kit/core`, has had no release since
December 2024. It needed code of ours for the keyboard, for a session that ends and for a lost
focus, and it throws an error of its own when a session ends during the hold. An own drag removes
31 kB, two thirds of the gap to Angular, and nearly all long tasks.

**Why rejected:** about 100 lines more replace it.

shadcn/ui is code to copy, not a package. For a tile and a board it has nothing to add, so it was
not used. Later, dialogs and menus would come from it or from Base UI (1.0 since December 2025).

### Option B: Angular with the CDK drag-drop, repaired

**Pros:** less code of our own for the pointer.

**Cons:** the hold, the second finger, the cancelled touch, the click after a drag and the keyboard
all need code around it, and part of that has to hide events from the library.

**Why rejected:** more to understand than the 233 lines that replace it.

## Not measured

- The feel under a real finger, iOS, touch on Windows, the Xeneon and a screen reader. Touch was
  emulated, in one Chromium on Linux.
- An upgrade of a grown app. The slice is small and used no router, forms or HTTP.
- Whether a long press opens a browser menu: the emulated one sends no `contextmenu`. A right click
  does, and both stacks prevent it.
- Angular Aria, Base UI and the React Compiler.

## Open Questions

- **Angular or React**, see "Decision".
- **swap or insert.** Both work in both stacks. With *swap*, two tiles trade places and nothing
  else moves, as the direction "Place" asks. With *insert*, all tiles between the two spots move by
  one, as in an ordinary sortable grid. The owner chooses after trying both with a finger: for
  sessions (B-212) and for widgets (B-403), which may differ.
- **May a move break a group?** B-212 groups the tiles by project, and in the spike a tile can go to
  any spot. This is for the owner too.

## Related Decisions

- **Decides:** D-05 in [ROADMAP §5](../ROADMAP.md#5-decision-register), when accepted
- **Depends on:** [ADR-0015](0015-control-center-a-hub-with-clients-in-this-monorepo.md)
- **Related to:** [ADR-0008](0008-vitest.md): `ng test` runs on Vitest too
