# Proposal

## Why

The settings of today have one section with one row, Brightness. The approved design has five sections, and the tokens
have six themes, six fonts and a switch for motion that no user can reach. B-124 left two faults here: the heading
"Appearance" is cut in three fonts in a window of 640 px, and after Esc or "Close" the keyboard focus is nowhere.

The item also asks for the first setting that all screens share. **None exists that would do anything when this item is
merged** ([question 1](design.md#questions-for-the-owner)). So this proposal is the page, and it says where the shared
part goes.

## What Changes

- **Three sections: Appearance, Keyboard and About,** each with an address of its own after `#`. Sections on the left,
  one page on the right, the lane stays, as in `docs/design/`. Alerts and Agents are not shown: nothing in them works yet.
- **Appearance gets the rest of the design:** the six themes, the six fonts, and motion "Full" or "Reduced", next to the
  brightness of today. A choice applies at once, to this browser only, to every window of it, and from the first frame of a
  page that is loaded.
- **Keyboard lists the keys that work:** the arrows, Enter, Esc, and `?`, which opens that list from anywhere. A key gets
  its line with the item that makes it work.
- **About:** the version, the number of the contract, and the licences of m-control, of the fonts and of the code in the
  page, readable inside of the page.
- **The two faults of B-124:** no heading is cut in any font down to 640 × 240, and leaving the settings puts the focus
  back on the button "Settings".
- **`docs/design/README.md`** gets what differs from the mockup on purpose.

**Not part of this change**

| What | Where it goes |
|---|---|
| The table, the shape, the topic and the route of the shared settings | B-209, with the alert limits, the first setting that all screens share (question 1). `BACKLOG.md` is the orchestrator's: B-111 loses that sentence and the first half of "a shared setting reaches the other screens at once", B-209 gets both |
| The section Alerts | B-209 (limits, what a failure does) and B-210 (sound, quiet hours) |
| The section Agents | The observers, Phase 2 |
| The key N, and the sentence "No single key approves anything" | The item that brings the jump to the longest wait, and the one that brings Approve |
| The settings in the kitchen sink and in `pnpm look` | The new item that B-125 names for the rest of the page. Here `smoke-page` checks them in the built page |
| A line around a choice that is not chosen, in High contrast | Found here, see the design. A token, so an item of its own |

## What a user notices

The owner's yes to this proposal is also the go for the merge, when the result is this list:

1. Settings has three sections on the left. A tap, a click, or the arrows and Enter open each. The lane stays where it is.
2. A tap on a theme, a font or "Reduced" changes the whole page at once. After a reload the page has that look from its
   first frame, and a second window of the same browser follows within a second. Another browser stays as it was.
3. Keyboard lists four keys, and each of them does what its line says. `?` opens that list from the board too.
4. About says the version and the contract, and "Show the licences" shows their texts without leaving the page.
5. Esc, "Close" and the back button lead back to the board, and Enter then opens the settings again.
6. Nothing is cut in any font on the strip, the desktop, the ultrawide, in 844 × 300 and in 640 × 240. In the two low
   windows the page of a section scrolls, and nothing else does.

## Questions for the owner

Two, in [design.md](design.md#questions-for-the-owner), with the advice and what another answer costs.

## Capabilities

### Modified Capabilities

- `dashboard`: sections of the settings, the look of a screen (theme, font, motion), the list of keys, About, and where the
  focus goes.

## Impact

`apps/dashboard` only: `src/shell/` (settings, appearance, places, routes, shell, styles), `public/appearance.js`,
`angular.json` (one more asset, the licence of m-control), its tests, and `scripts/smoke-page-shell.mjs`. `docs/design/README.md`,
`CHANGELOG.md`. No change of `packages/contracts`, `packages/tokens`, the hub or the store, and no new package.
