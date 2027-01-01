# Proposal

**This is a proposal only.** No product code is written yet. It was cut from the proposal of B-115 (#52) on 2026-12-29,
with the owner's answers of that day built in. It is written as if B-115, the event stream, were merged.

## Why

The hub can tell its clients what happens (B-115), but it forgets everything when it stops, and a request that is sent
twice runs twice. Settings (B-111), alerts (B-209) and every action on an agent need a place that survives a restart,
and the promise that a repeated request does not run again (ROADMAP §3, "Ready for trusted devices"). B-114 promised
that a device that signs in does not go unseen: that needs a record that stays. This item also decides D-09: what the hub
stores its data in.

## What Changes

**Step 1, the store.**

- **One SQLite file, `hub.db`, in the state folder,** opened with `node:sqlite`, which is part of Node. This decides
  D-09.
- **A change of its layout (a migration) runs at the start of the hub, in full or not at all,** after a copy was made.
- **An update whose new hub cannot change the store** leaves the store as it was. The new version stays, and the message
  says why and how to go back. The installer undoes nothing (the owner, 2026-12-29).
- **After a rollback, the older hub goes on** with the store of the newer one, as long as that one only added things.
  When it cannot, it does not start, and says in plain words what happened and what to do (the owner, 2026-12-29).
- **A damaged store is set aside, and the hub starts with an empty one. The user is told without asking** (the owner,
  2026-12-29): where a hub is started, in `mctl hub status`, and on every screen of the dashboard. The two faults of
  `devices.json` that B-114 reports only in `mctl hub status` are told in the same places.
- **The audit:** one record for every device that is added.
- The trial of the installer (`--check`) tries the store in memory.

**Step 2, actions.**

- An action that is sent again gets the first answer and does not run again. The same key with another body is refused.
  After a stop in the middle the answer is `OUTCOME_UNKNOWN`.
- Every action that ran is in the audit once, with the device that sent it.
- No real action exists yet. The first one comes with B-111 or B-209. Until then this is proven with routes that exist
  only in tests.

**What a user notices:** nothing on a good day. After a damaged store, or a damaged list of devices, `mctl hub start`
and the installer say so in the moment in which the hub starts.

**Not part of this change:** settings and their table (B-111); what was acknowledged or snoozed (B-209); the part of
the dashboard that shows a notice of the hub (B-105, or this item if B-105 is merged first: see the design); a command
that shows the audit; restoring a copy of the store by a command.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `hub`: the store, what a start does with it, the audit, and what the hub tells when something was wrong at its start.
- `hub-api`: what happens to an action that is sent again, and the notices in the first message of the stream.
- `installation`: an update and a rollback when the store cannot be used.
- `cli`: `mctl hub start` says what was wrong at the start of the hub, and `mctl hub status` has a line for the store.

## Impact

- **No new dependency.** `node:sqlite` is part of Node. In Node 24.24.0 it is marked "release candidate" (since
  24.15.0) and prints no warning. `engines` says `>=24`, which also allows 24.0 to 24.14: see the design, decision 1.
- **`packages/contracts`:** one more field in `start`, the list of notices, and a new version. No route, no error code.
- **`apps/hub`:** `adapters/store/` is the only place that knows SQLite. `adapters/api.ts` gets the key of an action
  before its handler. `check.ts` tries the store in memory.
- **`packages/core`, `apps/mctl`:** one more field in the status of the local channel, and `mctl hub start` prints what
  `mctl hub status` prints about a fault at the start.
- **`scripts/install.mjs`, `scripts/launcher/`:** no change. The hub ends with its reason, and what is there shows it.
- **New files in the state folder:** `hub.db`, next to it `hub.db-wal` and `hub.db-shm` while the hub runs, and a folder
  `backups/`. They belong to no version. From now on an older and a newer hub can meet the same store.
- **CI:** an estimated 15 to 30 seconds more in the integration tests on Windows (design, "Tests").
- **Documents:** D-09 becomes "Decided" in `docs/ROADMAP.md`, with an ADR for the store. A note in ADR-0016.
  `apps/hub/AGENTS.md` and `REVIEW.md` get the rules for a migration and for the answer of an action.
