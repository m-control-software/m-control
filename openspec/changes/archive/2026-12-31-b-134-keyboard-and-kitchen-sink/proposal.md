# Proposal

## Why

The owner saw on Windows that the ring of the keyboard focus is cut in the list of the settings, and no check had. A check
that looks at every ring found more of them. The verifiers of B-111 and B-125 left a few more faults of the keyboard. And
`pnpm look` still drew screens by hand that the page has by now, because the kitchen sink had only the tiles and the lane.

## What Changes

- **The ring of the focus is whole on every control.** In the list of the sections and on every tile it is inside of the edge
  now, as it was on a board that scrolls. The lane and the notices, where they scroll, bring a control into view with its ring.
- **An open notice keeps the arrow keys.** They led to "Settings".
- **The focus goes to "Settings" when the bar or the foot of the lane goes,** and is not nobody's.
- **Right leads from the list of the sections into the page of the open one,** also in a small window.
- **Names in full that have no room above or below their tile are beside it,** and no longer over its time.
- **`#/kitchen-sink` shows whole pages too:** the notices, a board without a session, the sign-in, the settings, the bar and
  the foot. `pnpm look` fails when a component of the page is not there, and its specimen has no built settings any more.
- The spec said that a font applies at once. It applies as soon as its files are there, as the page has done all along.

## Capabilities

### Modified Capabilities

- `dashboard`: the ring and the way of the keyboard focus, where the names in full are, the kitchen sink, and the font.

## Impact

- **Looks:** the ring of a tile is inside of the tile on every board. Its colours and its width are as before.
- **Checks:** `smoke-page` gives the focus to every control in every place and window.
- **Contracts, store, dependencies:** none.
