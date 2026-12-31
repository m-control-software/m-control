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
- **About:** the version of the page, since when this screen is signed in and as which device (the sentence that the
  board has today, and loses with the tiles of B-125), and two sentences on the licences of m-control and of its fonts.
- **A choice looks like a button in every theme:** a thin line around each, which High contrast lacked.
- **The two faults of B-124:** the heading of a section fits in every font down to 640 × 240, and leaving the settings
  puts the focus back on the button "Settings".
- **`docs/design/README.md`** gets what differs from the mockup on purpose.

**Not part of this change**

| What | Where it goes |
|---|---|
| The table, the shape, the topic and the route of the shared settings | A new item right before B-209, with the alert limits, the first setting that all screens share (question 1, advice d). `BACKLOG.md` is the orchestrator's: B-111 loses that sentence and "a shared setting reaches the other screens at once", the new item gets both |
| The section Alerts | B-209 (limits, what a failure does) and B-210 (sound, quiet hours) |
| The section Agents | The observers, Phase 2 |
| The key N, and the sentence "No single key approves anything" | The item that brings the jump to the longest wait, and the one that brings Approve |
| The settings in the kitchen sink and in `pnpm look` | The new item that B-125 names for the rest of the page. Here `smoke-page` checks them in the built page |
| The texts of the licences on the screen | Nobody asked. They are files of the page already. One more page if the owner wants it (question 2) |
| Telling that the hub is newer than an open page | Found here, see the design. About the whole page, so an item of its own |

## What a user notices

The owner's yes to this proposal is also the go for the merge, when the result is this list:

1. Settings has three sections on the left. A tap, a click, or the arrows and Enter open each. The lane stays where it is.
2. A tap on a theme, a font or "Reduced" changes the whole page at once. After a reload the page has that look from its
   first frame, and a second window of the same browser follows within a second. Another browser stays as it was.
3. Keyboard lists four keys, and each of them does what its line says. `?` opens that list from the board too.
4. About says the version of the page, and "signed in since … as …" with the id that `mctl hub devices` lists.
5. Esc, "Close" and the back button each lead from any section back to where you were, and Enter then opens the
   settings again.
6. In High contrast every choice has a line around it, and the chosen theme has its check in the corner of its tile.
7. In the built page nothing is cut in any font on the strip, the desktop, the ultrawide, in 844 × 300 and in
   640 × 240, with each theme chosen. Where a section has no room, its page scrolls. At 640 × 240 the list of sections
   scrolls too, and "Close" stays.
8. A font that is chosen while the hub does not answer changes nothing until it does, and no text disappears.

**Built after B-125.** "Reduced" stops the first things that move, and those come with its tiles.

## Questions for the owner

Two, in [design.md](design.md#questions-for-the-owner), with the advice and what another answer costs.

## Capabilities

### Modified Capabilities

- `dashboard`: sections of the settings, the look of a screen (theme, font, motion), the list of keys, About, where the
  focus goes, and where the page says which device it is.

## Impact

`apps/dashboard` only: `src/shell/` (settings, appearance, places, routes, shell, styles), `src/hub/` (the sentence of
the sign-in moves from the board), `public/appearance.js`, its tests, and `scripts/smoke-page-shell.mjs`. `docs/design/README.md`,
`CHANGELOG.md`. No change of `packages/contracts`, `packages/tokens`, the hub or the store, and no new package.
