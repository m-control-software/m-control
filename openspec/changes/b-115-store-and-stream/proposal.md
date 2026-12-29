# Proposal

**This is a proposal only.** It stops for the owner's answers to the five questions at the end of
[design.md](design.md). No product code is written yet.

## Why

After B-114 the hub knows who asks, but it has nothing to tell and nowhere to keep anything. The dashboard (B-105) and the
first tiles (B-109) need a stream of changes that survives a lost connection. Settings (B-111), alerts (B-209) and every
action on an agent need a place that survives a restart, and a way to make sure that a repeated request does not run
twice (ROADMAP §3, "Ready for trusted devices"). The same item decides D-09: what the hub stores its data in.

## What Changes

The item is an M on paper. Looked at closely it is an L, so the design proposes a cut into three parts, each of which can
be verified and merged alone (design, "The cut"). The parts, in the order in which they are built:

**Part 1, the event stream. B-105 and B-109 wait for this part only.**

- A WebSocket at `/api/stream`. The page of another origin is refused when the connection is made, by the gate of B-114.
  The credential and the cursor travel in the first message of the client, never in the address.
- After that message the hub sends `start`, then a snapshot or the changes since the cursor. A cursor is valid only for
  the run of the hub that made it, and nobody but that hub can read it.
- **The hub decides who sees what:** a device elsewhere gets nothing about a `local-only` session, title and branch go
  only to a device with `content`, and a session whose sensitivity nobody set is `local-only`.
- **A device that signs in shows up on every screen that is signed in already:** a second topic, `devices`.
- Limits: the size of a message, the number of connections, a reader that is too slow, a connection that is dead. A
  stop of the hub ends every stream.
- One new dependency, `ws` 8.23.4, and the contract gets version 3.

**Part 2, the store.**

- One SQLite file in the state folder, opened with `node:sqlite`, which is part of Node. This decides D-09.
- Changes of its layout (migrations) run at the start of the hub, in one step that either happens in full or not at all,
  after a copy of the store was made.
- Rules for an update that fails because of the store, for a rollback to an older version, for a store that is damaged,
  and for what the trial of the installer (`--check`) tries.
- Its first content is the audit: one record for every device that is added or removed.

**Part 3, actions.**

- An action that is sent again gets the first answer and does not run again. The same key with another body is refused.
  After a stop in the middle the answer is `OUTCOME_UNKNOWN`.
- Every action that ran is in the audit once, with the device that sent it.
- No real action exists yet. The first one comes with B-111 or B-209. Until then this is proven with routes that exist
  only in tests.

**Nothing changes for a user yet,** except one more line in `mctl hub status` when the store was replaced. The stream has
no client in the repository until B-105.

**Not part of this change:** sessions themselves (B-109, B-201), settings and their topic (B-111), the page that shows
a new device (B-105), a list of devices and a way to remove one (B-105 or B-202), a command that shows the audit, other
devices and a remote transport (Phase 7).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `hub-api`: the event stream (how a client connects, what it gets, who sees what, the limits), the topic `devices`,
  and what happens to an action that is sent again.
- `hub`: the store (where it is, what a start does with it, what survives a crash), the audit, and what a stop does with
  streams and with the store.
- `installation`: an update and a rollback when the store cannot be used.
- `cli`: one more line of `mctl hub status`.

## Impact

- **One new dependency: `ws` 8.23.4** in `apps/hub`, with `@types/ws` for the build. It was published on 2026-12-18, has
  no dependencies and no install script. `@hono/node-server`, which the hub has already, is built for it. Tried: the hub
  stays one file when it is bundled (design, "What was tried").
- **`node:sqlite` needs no package.** In Node 24.24.0 it is marked "release candidate" (since 24.15.0) and prints no
  warning. Node 22 still prints one. `engines` says `>=24` today, which also allows 24.0 to 24.14: see the design,
  decision 1.
- **`packages/contracts`:** version 3 (B-114 takes 2): the first message of a client, the topic `devices`, one more key
  in the snapshot, the codes with which a stream is closed.
- **`apps/hub`:** new folders in `domain/` (who sees what, the list of changes) and `adapters/` (the WebSocket, the
  store). `apps/hub/src/check.ts` tries the store in memory.
- **New files in the state folder:** `hub.db`, next to it `hub.db-wal` and `hub.db-shm` while the hub runs, and a folder
  `backups/`. They belong to no version. From now on an older and a newer hub can meet the same store.
- **`scripts/install.mjs`, `scripts/launcher/`:** nothing, if the owner follows the advice in question 2.
- **CI on Windows:** about 25 to 45 seconds more in all three parts together, estimated (design, "Tests").
- **This change is written as if B-114 were merged.** B-114 is being built on `b-114-access-and-settings` (#49). What
  depends on its final code is listed in the design, "What depends on B-114".
- **Documents:** D-09 in `docs/ROADMAP.md` becomes "Decided", with an ADR for the store (part 2). Notes in ADR-0015 and
  ADR-0016. `apps/hub/AGENTS.md` gets the rules for a migration.
