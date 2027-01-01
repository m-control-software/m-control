# packages/tokens — Agent Guide

For work in this folder, on top of the root `AGENTS.md`. What the design is and why:
`docs/design/README.md`.

## Rules

- **The source is data** in `packages/tokens/src`, and `pnpm build` in here makes
  `packages/tokens/dist/tokens.css` from it. A client that cannot read CSS uses the
  data. Never write a value into css.ts that is not in the data.
- It imports nothing, not even a Node built-in: it also runs in the browser.
- How many columns a board has, and which kind of tile, is `boardPlan` in `board.ts`. `TILE_MIN` is the
  smallest tile in which nothing is cut. The large one is never raised over 67: that is a tile on the Xeneon.
- A size is in one place, `sizes.ts`. The sizes for fingers and the smallest text on
  the strip are not tried on the Xeneon yet (O-6), so expect them to change.
- A new colour needs a line in `contrast.ts` that says what it meets and why. Never
  lower a limit, and never move a pair to `NOT_NEEDED`, to make a check pass.
- Add a token when a screen needs it, not before.
- A font file needs its copyright in `fonts.ts` and its licence in
  `packages/tokens/fonts/OFL.txt`. Whoever ships the fonts ships that file too.
- Reduced motion works through the CSS alone. `element.animate()` in JavaScript is
  the exception: such code has to ask `prefers-reduced-motion` itself.

## Using it

- Styles: `@import '@m-control/tokens/tokens.css'` in a style sheet. The attributes
  are listed at the top of `packages/tokens/src/css.ts`.
- Code: `import { STATUSES, ICONS } from '@m-control/tokens'`.
- Components write no value themselves; `pnpm raw-values` checks it.

- `pnpm build` of the repo builds this package before `apps/dashboard`, which takes the CSS and the
  fonts, with their licence, into the page.

## The specimen is not the design

`scripts/look/` draws enough of each screen to check the tokens. It is a test page, and may be
simpler than the design. Do not copy the layout of a component from it: the mockup and
`docs/design/README.md` decide. What is complete is the list of changed tokens there,
"What B-102 changed".

## Checks

- `pnpm vitest run packages/tokens`: contrast in every theme, and the CSS.
- `pnpm look`: the screens of the specimen, and the real tiles, lane and whole pages of the built page
  (`apps/dashboard/src/kitchen-sink`), in every font, in the installed Chrome. It fails when a
  word of m-control is cut off or covered, and when a control or a text is too small.
  Run `pnpm build` and then it after a change of a font, a size or a text.
- An item that builds a component of the specimen adds it to the kitchen sink, and takes it out of
  the specimen with the last screen that has it.
