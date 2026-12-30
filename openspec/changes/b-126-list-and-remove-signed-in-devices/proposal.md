# Proposal

## Why

`devices.json` only grows. Every new browser adds an entry, a cleared storage adds one, and since B-123 a tab that is
closed during its sign-in leaves one that no browser holds. Nothing removes an entry, so a credential that was copied
cannot be taken back: it works on this machine for as long as the file has it.

## What Changes

- **`mctl hub devices`** lists who is signed in: a short id, what it is, when it was added, when it was last here, and
  how many pages it has open now.
- **`mctl hub devices remove <id>`** signs one out, over the local channel. Its open streams end in the same moment,
  with the code for "not signed in", and its credential is refused from then on, by this hub and by every version that
  reads the file later. The command line itself is refused.
- **`mctl hub devices remove --unused`** removes what no browser uses, by a rule that the list shows first
  (question 2).
- **Every other screen is told:** the topic `devices` gets `gone`. **The contract gets version 7.**
- **The hub notes when a device was last here,** at most once an hour, in `devices.json`. Without that the list cannot
  answer "which one is it" (question 1).
- The audit gets a record for every removal.
- The page: a browser that was removed says what it says today for a credential that the hub does not know, with one
  more reason named (question 3), and a page that is signed in says which device it is (question 1).
- `--demo` works on all of it, for the list of the demo hub.

**Not part of this change:** a list or a button on the page (B-111 or B-703), names for devices, an expiry, and
anything for a device that is not on this machine (B-703).

## What a user notices

The owner's yes is the go for the merge only when the result is this:

1. `mctl hub devices` shows one line for each browser that is signed in and one for the command line. A browser with
   the dashboard open says how many pages; one that is closed says the day it was last here.
2. The page of a browser says which line is its own.
3. `mctl hub devices remove <id>` with a page of that browser open: within a second that page says that it is not
   signed in, and how to sign in. A second browser with the dashboard open counts one device less, without a reload.
4. The removed browser stays out after `mctl hub stop` and `start`, and after a rollback to the version before this
   one. `mctl hub open` in it signs it in as a new device.
5. `mctl hub devices remove` with the id of the command line removes nothing, and says why.
6. `mctl hub devices remove --unused` removes exactly the lines that the list has marked, and no browser that has a
   page open.
7. Nothing else changes: `mctl hub open`, `status`, `start` and `stop` are as before, and no browser has to sign in
   again because of the update.

## Capabilities

### Modified Capabilities

- `hub`: the two commands of the local channel, what a removal does and in which order, when a device was last here,
  the record of the audit.
- `hub-api`: `gone` for the topic `devices`.
- `cli`: `mctl hub devices` and `remove`.
- `dashboard`: a device that is gone leaves the page, what a removed browser says, and which device a page is.

## Impact

- **Size:** the item says S. What "Done when" asks for is an S: about 90 lines in `apps/hub`, 110 in `apps/mctl`, 50
  in `packages/core`, 15 in `packages/contracts`, 15 in `apps/dashboard`; tests about 350. "Last here" and `--unused`
  add about 70 lines and 120 of tests, which makes it a large S. **Where to cut:** `--unused` first (question 2, a),
  then "last here" (question 1, a). A prototype of the hub part ran with real processes (`design.md`, "What was
  tried").
- **The contract:** version 7, on top of 6 from B-106. A page of version 6 loads itself again, as for every change.
- **Between versions:** an older hub does not know the two commands, and `mctl` says that the hub has to be replaced.
  An older `mctl` prints its usage. `devices.json` gets two optional fields, and an older hub keeps them.
- **Dependencies:** none. **The store:** no new table or column.
- **Documents:** `QUICKSTART.md`, `apps/hub/AGENTS.md`, `apps/mctl/AGENTS.md`, `packages/contracts` (generated files),
  `CHANGELOG.md`.

## Questions for the owner

Each has the real output in [design.md](design.md#what-mctl-prints). No question needs a picture.

1. **How do you know which line is which browser?** The hub cannot know that a browser is "the kiosk". All of them are
   Chrome or Edge on this machine, so what a browser says about itself tells five of them apart no better.
   - a) The list has the id, the day it was added, and how many pages are open **now**. Nothing is written to the
     disk. To find a browser you close its tab and look which line lost its page. A browser that is closed is a line
     with a date and nothing else.
   - **b) As a), and "last here", and the page says its own id (advice):** "This browser is signed in since
     12 December, as 3f9a1c2e". You look at the screen and know the line. "Last here" tells the browser of every day
     from the one of three weeks ago. Costs one small write to `devices.json` per browser and hour at most.
   - c) As b), and you can name one: `mctl hub devices name 3f9a kiosk`. The most comfortable, and a third command, a
     field on every screen and a change of the contract more. B-703 plans names with pairing; I would leave it there.

2. **The rubbish of half a year: one command for all of it?**
   - a) No. One `remove` for each line.
   - **b) `mctl hub devices remove --unused` (advice):** removes a browser that has no page open and was not here for
     30 days, or never was and is older than an hour (the tab that was closed during its sign-in). The list marks
     these lines, so you see before what will go. Needs "last here" from question 1 b. A browser from before this
     version has no "last here": it counts from the day of the update, so the command removes nothing old in the first
     30 days.
   - c) `remove --not-open`: everything without a page open at this moment. Needs nothing written, and works on the
     first day. But a kiosk whose browser is closed for the night is signed out, and you find out in the morning.

3. **What does the removed browser say?** Today a page whose credential the hub does not know says: "Not signed in.
   This browser was signed in before, but the hub does not know it now", and tries its old credential once a minute.
   - **a) The same, with the second reason named (advice):** "… the hub does not know it now: it was removed with
     `mctl hub devices`, or the hub lost its list of devices." The hub answers a removed credential exactly like one
     that it never knew, so whoever copied one learns nothing from it. The page goes on trying once a minute, which
     costs nothing, and `mctl hub open` signs it in again.
   - b) The hub tells a page that is open at that moment "you were removed". That page says so, forgets its
     credential and stops trying. But a page that was closed at that moment can never be told, so the same fact has
     two texts, and it is a new code in the contract. Whoever holds a copy is told that you have noticed.

4. **The disk is full, or another program holds the file, at the moment of a removal.**
   - **a) The browser is out at once, for as long as this hub runs (advice).** `mctl` says that the file could not be
     written, exits with 1, and the hub tries again every minute; `mctl hub devices` says so until it is done. If the
     hub is stopped before that, the browser is known again after the next start.
   - b) Nothing happens until the file is written: the browser stays signed in, and `mctl` says so. One state, on the
     disk and in memory. But with a full disk you cannot take a copied credential back at all.

**Decided here, say so if you want it otherwise:**
- An id can be given by its first characters, four at least, when only one line begins with them.
- A removal ends the streams of that device and refuses its next request. A request that the hub is answering at that
  moment is answered. Today that is nothing but a sign-in, which needs no credential.
- A one-time code that is open stays good for its minute: it belongs to no device, and only this account can make
  one.
- A copy of `devices.json` from before a removal that is put back brings the device back. Whoever can write that file
  can add a device anyway (B-114). An older hub on the file does not bring it back.
- The removed browser is not told that it is gone. Its stream ends, as for a credential that nobody knows.
- An entry that this hub cannot read as a device (a place or a kind from a newer version) is listed as "other" and
  can be removed.
- "Last here" is not in the contract: a `changed` for every screen every hour would say nothing. A list on the page
  (B-111 or B-703) adds it.
- No command works without a hub that runs: only the hub writes the file.
- The dates are days as `2026-12-12`, in the time of this machine.

**Where the item is wrong:** "every other screen shows that it is gone" can be seen today only as a number: the page
has no list of devices, only "The hub knows no session, and 3 devices". The test reads the stream. And B-703 replaces
the identity of a device (a key pair, an expiry, a name), so nothing here should grow beyond what this machine needs.
