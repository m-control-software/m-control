# Proposal

## Why

`devices.json` only grows. Every new browser adds an entry, a cleared storage adds one, and since B-123 a tab that is
closed during its sign-in leaves one that no browser holds. Nothing removes an entry, so a credential that was copied
cannot be taken back: it works on this machine for as long as the file has it.

## What Changes

- **`mctl hub devices`** lists who is signed in: a short id, what it is, when it was added, when it was last here, and
  how many pages it has open now.
- **`mctl hub devices remove <id> [<id> ...]`** signs out one or several, over the local channel. The open streams of each
  end in the same moment, with the code for "not signed in", and its credential is refused from then on, by this hub and
  by every version that reads the file later. All ids are looked up first: when one of them is not known, is not clear or
  is the command line, nothing is removed.
- **Every other screen is told:** the topic `devices` gets `gone`. **The contract gets version 7.**
- **The hub notes when a device was last here,** at most once an hour, in `devices.json`. Without that the list cannot
  answer "which one is it".
- The audit gets a record for every removal.
- The page: a browser that was removed says what it says today for a credential that the hub does not know, with one
  more reason named, and a page that is signed in says which device it is.
- `--demo` works on all of it, for the list of the demo hub.

**Not part of this change:** a list or a button on the page (B-111 or B-703), names for devices, an expiry, and
anything for a device that is not on this machine (B-703).

## What a user notices

The owner's yes is the go for the merge only when the result is this:

1. `mctl hub devices` shows one line for each browser that is signed in and one for the command line. A browser with
   the dashboard open says how many pages; one that is closed says the day it was last here. A browser from before this
   version says "not known" there, until it is here for the first time.
2. The page of a browser says which line is its own.
3. `mctl hub devices remove <id>` with a page of that browser open: within a second that page says that it is not
   signed in, and how to sign in. A second browser with the dashboard open counts one device less, without a reload.
4. The removed browser stays out after `mctl hub stop` and `start`, and after a rollback to the version before this
   one. `mctl hub open` in it signs it in as a new device.
5. `mctl hub devices remove` with the id of the command line removes nothing, and says why.
6. `mctl hub devices remove` with several ids removes each of them and says one line for each. When one of the ids is
   wrong, it says which, and removes none.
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

- **Size:** the item says S, and with "last here" it is a large S. A prototype of the hub part ran with real processes
  before the proposal (`design.md`, "What was tried").
- **The contract:** version 7, on top of 6 from B-106. A page of version 6 loads itself again, as for every change.
- **Between versions:** an older hub does not know the two commands, and `mctl` says that the hub has to be replaced.
  An older `mctl` prints its usage. An entry of `devices.json` gets one optional field, and an older hub keeps it.
- **Dependencies:** none. **The store:** no new table or column.
- **Documents:** `QUICKSTART.md`, `apps/hub/AGENTS.md`, `apps/mctl/AGENTS.md`, `packages/contracts` (generated files),
  `CHANGELOG.md`.

## What the owner answered

On 2026-12-30, with the questions in #64:

1. **How do you know which line is which browser?** By "last here", and by the page, which says its own id: "This browser
   is signed in since 12 December, as 3f9a1c2e". No names; B-703 plans them.
2. **The rubbish of half a year: one command for all of it?** No rule of 30 days, which is too much for a few lines a
   year. `remove` takes several ids at once instead.
3. **What does the removed browser say?** The same as today, with the second reason named. The hub answers a removed
   credential exactly like one that it never knew, so whoever copied one learns nothing from it.
4. **The disk is full, or another program holds the file, at the moment of a removal.** The browser is out at once, for as
   long as this hub runs. `mctl` says that the file could not be written, exits with 1, and the hub tries again every
   minute; `mctl hub devices` says so until it is done. If the hub ends before that, the browser is known again after
   the next start.

**Decided in the proposal and while it was built:**
- An id can be given by its first characters, four at least, when only one line begins with them. The same one twice
  counts once.
- With several ids, one that cannot be written does not stop the others. The exit code is 1 when one of them could not
  be written or was not removed.
- A stop of the hub gives a removal that is not on the disk yet one more try, within the time that a stop has.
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
