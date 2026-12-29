# Tasks

**Nothing here starts before the owner's yes to this proposal,** and not before B-115 is merged. A test comes first in
each group, and is seen failing. The work has two steps, and a verifier looks at each (design, "Is it still an M").

## Step 1: the store

### 1. The file

- [x] 1.1 Find out which Node the daily machine has, and whether `engines` can say `>=24.15` (design, decision 1)
- [x] 1.2 The interfaces in `app/`, and `adapters/store/` with `node:sqlite`: open, the settings of decision 1, close.
  `pnpm boundaries` allows `node:sqlite` there and nowhere else in the hub
- [x] 1.3 Migrations: from nothing and from each older layout, in one transaction; one that fails leaves everything as
  it was; the copy before, and only the two newest are kept
- [x] 1.4 The test for "adding only", by comparing the tables before and after each migration

### 2. The cases of a start

- [x] 2.1 A newer layout that this hub can use, and one that it cannot. The message of decision 3, with only the ways on
  that exist
- [x] 2.2 Damaged in each of the ways that were tried: set aside, a new store. Held by another program, no rights, a
  full disk: not started, the file unchanged
- [x] 2.3 The order of a start and of a stop in `hub.ts`. With a real hub: killed while it writes and started again;
  after a stop the state folder can be deleted

### 3. The audit of devices

- [x] 3.1 One record for a device that signs in. No credential or code in any file. A record that cannot be written
  does not undo the sign-in

### 4. Told without being asked

- [x] 4.1 `notices` in `StreamStart`, with samples. Raise `CONTRACT_VERSION`, run `pnpm contracts`
- [x] 4.2 The three notices from the store and from the list of devices: in the log, in the status of the channel, in
  `start` for a device with `admin`, and an empty list for any other
- [x] 4.3 `mctl hub start` prints what `mctl hub status` prints about them, with exit code 0; also when the hub runs
  already, and through `--after-switch`. `mctl hub status` gets the block for the store
- [x] 4.4 If B-105 is merged: the strip of the dashboard that shows a notice. If not: a line for B-105 in the handoff

### 5. Update, rollback and the trial

- [x] 5.1 `--check` with a store in memory. A version whose migration fails on an empty store is not switched to
- [x] 5.2 The installer with a hub that fails because of its store: the new version stays, the message, and the old hub
  after `mctl rollback`. No change in `scripts/install.mjs` and `scripts/launcher/` is expected; say so if one is needed
- [x] 5.3 `mctl rollback` back and forward over a store with a newer layout, and back to a version that cannot use it
- [x] 5.4 **The commit of step 1:** `pnpm verify` step by step, and its hash in the pull request

## Step 2: actions

### 6. The key of an action

- [x] 6.1 A migration that adds the table of keys, and passes the test for "adding only"
- [x] 6.2 In `adapters/api.ts`, after the gate and the check of the body: the five cases of decision 6, with routes of
  the tests. Two requests at the same moment
- [x] 6.3 A key belongs to a device; a refused request does not use it up; the order of fields does not matter; a
  store that cannot be written answers `INTERNAL` and uses no key
- [x] 6.4 One record in the audit for each action that ran, none for a repeated or a refused one, and no content
- [x] 6.5 Keys older than 24 hours go, at the start and once an hour, with a clock of the test
- [x] 6.6 With a real hub: a stop in the middle of an action, a new start, and `OUTCOME_UNKNOWN`

### 7. Documents and the handoff

- [x] 7.1 The ADR for D-09 and "Decided" in the register; a note in ADR-0016; the README on the files of the store;
  `apps/hub/AGENTS.md` and `REVIEW.md`; ROADMAP §3; `CHANGELOG.md`
- [x] 7.2 `pnpm verify` step by step, one full run of CI on the last commit, and the seconds that the new tests
  add on Windows. The three full attempts come after the merge of `main`, by decision of the orchestrator
