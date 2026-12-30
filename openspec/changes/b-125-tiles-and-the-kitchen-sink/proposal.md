# Proposal

## Why

The hub sends sessions since B-123 and a demo hub has twenty of them since B-106, but the page draws none: the place of
the board says "20 sessions, not shown yet". The approved design is a board of tiles. And `pnpm look` checks a specimen
that was written for the tokens, so a real component can be cut or covered without any check noticing.

## What Changes

- **The board shows every session as a tile,** as the approved design has it: large up to 8 sessions, compact from 9 to
  20, in every status, with the words, the icon and the colours of `packages/tokens`. A tile keeps its spot. The times on
  it follow the clock.
- **On the Xeneon, 8 sessions are large tiles in every font.** In a smaller window the board first gets fewer columns,
  then compact tiles, then it scrolls. A text of the page that has no room takes a shorter form. A status and a time
  are never cut or covered.
- **A name that is cut can be read in full** with a mouse or the keyboard: a tooltip on mouse-over and on focus, only
  when the name is really cut. Project and branch lose their middle.
- **While the hub does not answer, no tile is lit.** Every tile is "No reading", hatched, on its spot, and says what it
  was last. The lane adds "The board shows what it said last."
- **A kitchen sink at `#/kitchen-sink`:** every tile in every state, with a time that stands still. `pnpm look` opens it
  in the built page, in every font, and fails when it finds less than it expects.
- **The lane says who needs you** (question 2, built last): "2 need you", "6 of 8 read clearly"; with no wait, who
  cannot say if it waits; "Can't tell" when nobody can be read.

**Not part of this change,** and who has it: the list of waits in the lane, alerts, the takeover, "Got it" and
"Remind me" (B-209); the details and the chat of a session, so what a tap opens, and "Answer here" (B-212 and the items
of Phase 2 for managed sessions); moving a tile, groups by project, the empty spot of an ended session (B-212); the kitchen sink for the rest of the
page (a new item); the settings for the limits, themes and
fonts (B-111); real sessions (B-109); pictures as baselines (B-107); a look at it on the Xeneon (O-6).

## What a user notices

1. `mctl hub start --demo` and `mctl hub open --demo` show eight tiles as in `docs/design/images/strip-two-waiting.png`,
   and `--demo=twenty` twenty as in `strip-20-sessions.png`.
2. The two that wait are lit and have a wait bar that fills. Nothing else has the strongest colour.
3. A window of 844 × 300 shows compact tiles, three in a row, and with twenty the board scrolls. Every status and every time can be
   read.
4. The mouse over "quillbase-doc…r-service" shows the whole name. On the Xeneon, by touch, nothing pops up.
5. `mctl hub stop --demo`: within two seconds every tile is hatched and says "No reading" and what it was last.
6. A tap on a tile does nothing yet, and a tile does not look as if it did.

## Questions for the owner

They are in [design.md](design.md), with a picture for each option. Each one says how much code another answer changes.
