# ADR-0017: Angular for the dashboard, with a drag of our own

**Status:** Accepted  
**Date:** 2026-12-28  
**Deciders:** Michał + Claude  
**Tags:** frontend, dashboard, dependencies

> **Note, 2026-12-30:** the page is served by the hub from memory, under a content policy that allows no inline
> script or style, so styles are files and never the `styles` of a component. The router, when it comes, keeps its
> place after `#`. The reasons are in the design of `b-105-page-from-the-hub` (decisions 1, 4 and 5).

## Context

The dashboard (B-105) needs a frontend stack. Agents write the code and review it, so the owner
asked for the stack that gives more **stability and flexibility**.

B-103 built the same slice in Angular 22 and in React 19: the strip of the approved
[design](../design/README.md), with lane, board, tiles and wait bar, and a drag that starts with a
long press. Both share the CSS, demo data, board logic and Playwright suite. React is there twice,
with a library for the drag and with the drag of the Angular one. The rules of the comparison were
committed before any code.

The code is deleted. It is in commit `1f388e3` of
[#43](https://github.com/m-control-software/m-control/pull/43), which `refs/pull/43/head` keeps.
The rules are there in `spike/CRITERIA.md`, and the full table is in the description of #43.

All three builds pass every pass-or-fail criterion, with own code for the drag and some changed rules
of the repo. What is left to weigh:

| | Angular 22, own drag | React 19, own drag | React 19, dnd-kit |
|---|---|---|---|
| Support | 24 months per major, [with dates](https://angular.dev/reference/releases) | No period stated. Security fixes [for all affected majors](https://react.dev/community/versioning-policy) | the same |
| Majors in three years, framework alone | 5. From v22 on, one a year | 1 | 1 |
| The same, with build and test tools. Vitest, 4 majors, comes on top in both | 5, on one schedule | 8, in four packages: React 1, Vite 3, its React plugin 2, Testing Library 2 | 8, and the library is at 0.5 |
| The slice on the previous major | Builds unchanged (21) | Builds, with one type to change (18) | Builds unchanged (18) |
| Runtime packages below 1.0 | None | `scheduler`, a part of React | 6 of the library, with one npm maintainer, and `scheduler` |
| Installed to build and test | 288 packages | 95 | 103 |
| TypeScript, while 7.1 is out | 6.0, by Angular and `typescript-eslint` | 6.0, by `typescript-eslint` | the same |
| Asks of the repo | A test run of its own (`ng test`), four `allowBuilds` entries, a change to `package-manager.int.test.ts`, which its lockfile content fails | `.tsx` in the ESLint and Vitest configs | the same |
| Own code for the drag | 240 lines | 255 lines | About 150 lines |
| JavaScript, gzip | 62 kB | 75 kB | 107 kB |
| Long tasks: 20 tiles, 10 updates a second, CPU slowed 6 times, 8 runs | 0 or 1 | 0 or 1 | 6 to 11 |
| 13 planted template mistakes caught | 12. Missed: a misspelled event name | 11. Missed: a misspelled ARIA attribute, a list without keys | 11, the same |

## Decision

**Angular.** It is close. By the criteria, in their order:

1. **Stability leans to Angular,** and this is a judgment. For Angular: each major has an end date,
   and one schedule covers framework, build, test builder and primitives. For React: alone it is
   calmer, 1 major against 5, and it brings a third of the packages. With the tools it needs, it is 8
   majors in four packages against 5. The dates and the one schedule weigh more here.
2. **Flexibility leans to React, by a little.** Its tests run in the Vitest of the repo, and it asks
   for less there. A widget loaded by name, a drag that no library offers and the amount of own code
   come out the same.
3. **Agents: about even.** Angular catches one mistake more.
4. **A tie goes to Angular.** This rule was written before the code: the owner knows Angular, and
   can judge the code himself in an emergency.

We look again if Angular shortens its support, if it is the only thing that keeps the repo on an old
TypeScript, or if a yearly upgrade turns into a project. CSS, board logic and Playwright tests do not
depend on the stack, so they would survive a change.

**The drag is our own**, on pointer events. It knows only spots, not sessions. `spot-drag.ts` in
`1f388e3` is the start for B-212 and B-403, and `drag.spec.ts` its test.

**A moved tile is inserted**, for sessions (B-212) and for widgets (B-403). It takes the spot, and
only the tiles from there towards its old spot, up to the first empty one, make room. The order is the owner's priority: a new
important session has to go first without breaking the order of the others. With *swap*, the tile that
was first would land at the end. The direction "Place" still holds, because tiles move only when he
moves one.

**A tile may leave the group of its project.** The group only decides where a new session appears.
After that, the owner's order wins.

## Consequences

### Positive
- ✅ One yearly upgrade covers the framework and its tools
- ✅ An update of a session redraws one tile, with no memoisation to forget
- ✅ The owner can judge the code in an emergency

### Negative
- ❌ At least one major every two years, or the support ends
- ❌ 288 packages to build and test, and the changes to the repo in the table (B-105 has the list)
- ❌ Component tests do not run in the Vitest projects of the repo
- ❌ A misspelled event name in a template, `(clik)="again()"`, is not reported
- ❌ TypeScript waits for Angular, also once `typescript-eslint` has moved on
- ❌ The drag is ours to maintain, on every browser and device

### Neutral
- ⚪ A widget named only by data and loaded when it is shown (B-403) took one small file. Its settings
  are not type-checked. React is the same in both.

## Alternatives Considered

### Option A: React with the same drag

**Pros:** three runtime packages and 95 in all; one major in three years; tests in the Vitest of the
repo; hardly a change to its configs; TypeScript is free of the framework.

**Cons:** build tool, test helpers, dialogs and menus are chosen and updated one by one. No period of
support is stated. A tile without `memo` redraws with every update of any session, and nothing
reports it; the React Compiler is made for that, and was not tried. A misspelled ARIA attribute and a
list without keys are not reported, though `eslint-plugin-react` has a rule for keys.

**Why rejected:** by a small margin, see "Decision".

### Option B: React with `@dnd-kit/react`

**Pros:** announcements, a drop animation and the lift on a hold come with it.

**Cons:** it is at 0.5, and [0.4](https://github.com/clauderic/dnd-kit/blob/main/packages/react/CHANGELOG.md)
broke its API in April 2026. It needed code of ours for the keyboard, a session that ends and a lost
focus. It throws an error when a session ends during the hold, adds 31 kB, and causes most of the
long tasks.

**Why rejected:** about 100 lines more replace it.

### Option C: Angular with the CDK drag-drop

**Pros:** first party, and less code of our own for the pointer.

**Cons:** alone it failed 17 of the 53 tests there were then. Ten have one cause that is quick to fix,
the click after a mouse drag. The others are the hold, the second finger, the cancelled touch, a
session that ends and the keyboard. Part of the code around it has to hide events from the library.

**Why rejected:** more to understand than the 240 lines that replace it.

## Not measured

- iOS, touch on Windows, the Xeneon and a screen reader. The suite emulates touch in Chromium on
  Linux. On one Android phone, in Chrome and in the Claude app, the owner confirmed that a long press
  selects no text and opens no menu.
- An upgrade of a grown app. The slice is small and used no router, forms or HTTP.
- Angular Aria, Base UI and shadcn/ui, which had nothing to add to a tile and a board.

## Related Decisions

- **Decides:** D-05 in [ROADMAP §5](../ROADMAP.md#5-decision-register)
- **Depends on:** [ADR-0015](0015-control-center-a-hub-with-clients-in-this-monorepo.md)
- **Related to:** [ADR-0008](0008-vitest.md): `ng test` runs on Vitest too
