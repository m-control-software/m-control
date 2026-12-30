# Proposal

## Why

The page of B-105 asks the hub once, when it is loaded, and then shows that answer for as long as the tab is open. A hub
that stops, hangs or is replaced leaves it saying "Signed in". The hub also reports what was wrong at its start
(B-119), and nothing shows that to anybody. This is part 2 of 4 of the old B-105: the page keeps the stream open,
says within seconds when the hub is gone, goes on by itself when it is back, and tells the notices of the hub.

## What a user notices

The owner's yes is also the go for the merge, when the result is what this list says.

1. **The page stays connected.** A second browser that signs in shows up on the page that is open already, without a
   reload. Until the tiles of B-125 the board says it in words: "No agents yet" with no session, and how many sessions and
   devices the hub knows otherwise.
2. **A hub that is gone is said within seconds, with the time:** "The hub does not answer. Since 14:29, for 3 min."
   Within two seconds when it was stopped or killed, within ten when it hangs. What the page still shows is marked as
   old (question 1).
3. **The page goes on by itself** when the hub answers again or a new one has started: within about seven seconds,
   without a reload and without a new code.
4. **Coming back to a tab or waking the machine never shows a calm old page.** The page asks the hub at that moment,
   and says "does not answer" when nothing comes within a third of a second.
5. **After an update of the hub the page loads itself again, once.** If the two still do not fit, it says so and stops
   loading.
6. **What was wrong at the start of the hub is told without asking,** and stays until it is closed (questions 2 and 3):
   a store that was replaced, a list of devices that was lost.
7. **Two tabs that open at once in a new browser make one device,** and both are signed in. A hub that answers late
   still signs the browser in, in place of leaving a device that nobody holds.
8. **Not told on the page, because it cannot be:** a hub that could not open its list of devices knows no browser, so no
   page gets its notice. The page says that this browser was signed in before and that `mctl hub status` says why.

## The questions for the owner

Pictures: `q1-hub-does-not-answer.png` and `q2-notice.png`, handed over with this proposal, not in the repository.

**1. The hub does not answer: what happens to the sessions on the board?** (picture 1) The lane says "Can't tell" and
since when, in every option. The tiles come with B-125; this decides the rule that they follow.

| | Leads to |
|---|---|
| **A** Only the lane says it | The least to build. Two tiles still look lit, although nobody knows whether they still wait: calm with old data |
| **B** Every tile becomes "No reading", hatched, and says what it was last | The look that exists for a session that cannot be read. Each tile keeps its spot. No tile is lit, so the strongest colour is not used for something that is not known |
| **C** The board steps back under one hatching, the tiles keep their colours | One still sees which ones waited. The texts are hard to read, and it is a second look for "not known" |

*Advice: B.* It is the rule the design has already ("hatched means not known"), and it needs no new look.

**2. Where does a notice of the hub stand, and how is it closed?** (picture 2)

| | Leads to |
|---|---|
| **A** In the lane, in full, with "Got it" | All of it without a tap. The lane of the strip is too small for it: the second wait loses its bar, and in the picture the logo and the clock are pushed out |
| **B** A line above the board, in full | The lane keeps its room. The tiles get lower while it is there and move when it comes and when it is closed, under a finger |
| **C** A row in the lane that names it ("Hub: began an empty store"), and opens the whole text over the board | Nothing changes its place. The full text is one tap, click or Enter away, and "Got it" or Esc closes it |

*Advice: C.* A notice is rare and not urgent, and it is the only one that moves nothing. None of the three uses the
strongest colour or red.

**3. A notice that you closed: may it come back while the same hub runs?** The hub repeats its notices to every page for
as long as it runs, which can be weeks, and says nothing by which a page could tell that run from the next one.

| | Leads to |
|---|---|
| **A** No change of the hub. Closed stays closed in that tab only | The notice is back with every reload, every new tab and every `mctl hub open`, until the hub is started again. Closing looks broken |
| **B** The hub says in its first message when it was started (contract version 5) | Closed stays closed in this browser, in all its tabs, until a hub that was started later reports that kind again. One field more in a contract, which stays for good. About 40 lines in `packages/contracts` and the hub, and half a session |

*Advice: B.* The same field lets B-111 show since when the hub runs. If B-106 changes the contract too, the second of
the two to be merged takes the next number.

### Decided, say so if not

- "Since 14:29, for 3 min": the time when the hub was last heard, and how long ago, both by the clock.
- The command under it is `mctl hub status`, which says both "none runs" and "it runs and does not answer". B-105 named
  `mctl hub start` there.
- Closing a notice counts for this browser. Another screen, such as the kiosk, shows it until it is closed there. One
  close for all screens would need the hub to keep it.
- Notices use neither the strongest colour nor red. They are closed with "Got it", as a takeover is.
- After a return to the tab the page waits a third of a second for the hub before it marks the board as old, so that a
  healthy page does not flicker at every return.
- The words of every state and notice are in `design.md`, "8. Words".

## Where the item is wrong, too large or too early

- **"Every notice is shown until it is closed" cannot hold for `devices-not-opened`** (tried): see point 8 above. The
  spec does not promise it.
- **"No device that no browser holds" cannot be kept by the page alone.** A tab that is closed while its code is
  traded leaves one (tried). Only a sign-in in two steps would end that, which is a change of the contract and of the
  hub for a rare case. Not advised: B-126 lists and removes devices.
- **A frozen hub cannot be made on Windows in CI** (there is no `SIGSTOP`). That row is tested on Linux, the other three
  on both, and the lid of O-15 covers Windows.
- **Size:** three sessions, the upper end of an M. If it runs over, the cut is after the service and its tests with a
  real hub, before the components.

## What Changes

- The page keeps one stream open, applies snapshots and changes, and connects again by the close code, with a growing
  pause. It asks the health on a timer and whenever it wakes up.
- It loads itself again once for another contract version or a message that it cannot read.
- It shows the notices of `start`, and remembers which were closed.
- The sign-in waits for a late answer and takes turns between tabs.
- With answer 3 B: `start` has `startedAt`, and the contract has version 5.

## Capabilities

### Modified Capabilities

- `dashboard`: the page follows the stream, says when the hub is gone, loads itself again, shows notices; the sign-in of
  two tabs and of a late hub.
- `hub-api`: `start` says when the hub was started. Only with answer 3 B: with A, that delta is deleted.

## Impact

- **Code:** about 550 lines in `apps/dashboard/src/hub/`, 40 in `packages/contracts` and `apps/hub`, 150 in
  `scripts/`; tests about 800. `who-am-i.ts` and `visit.ts` go.
- **After B-124:** `design.md`, "7. The seam with B-124". B-124 is merged first, and this part fills its three places.
- **Dependencies:** none.
- **CI:** the step `smoke-page` gets about 40 s longer: it waits for a hub that hangs and for one that is replaced.
