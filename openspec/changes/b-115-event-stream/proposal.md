# Proposal

**This is a proposal only.** No product code is written yet. The owner answered the questions of the first round on
2026-12-29: the item is cut in two. This change is the event stream. The store and the actions are B-119, with a change
of their own, `b-119-store-and-actions`.

## Why

Since B-114 the hub knows who asks, but it has nothing to tell. The dashboard (B-105) and the first tiles (B-109) need a
stream of changes that survives a lost connection, and the hub has to decide for each device what it may see
(ROADMAP §3, "Ready for trusted devices").

## What Changes

- **A WebSocket at `/api/stream`.** A page of another origin is refused when the connection is made, by the gate of
  B-114. The credential and the cursor travel in the first message of the client, never in the address.
- **After that message the hub sends `start`, then a snapshot or the changes since the cursor.** A cursor is good only
  for the run of the hub that made it, and nobody but that hub can read it.
- **The hub decides who sees what:** a device elsewhere gets nothing about a `local-only` session, title and branch go
  only to a device with `content`, and a session whose sensitivity nobody set is `local-only`. A device gets no message
  and no count for what it may not see.
- **A device that signs in shows up on every screen that is signed in already:** a second topic, `devices`.
- **Limits:** the size of the first message, the number of connections, a reader that is too slow. A stop of the hub
  ends every stream first.
- **A request for a WebSocket that the hub refuses is now answered and closed at once.** Until now the connection stayed
  open until the client hung up.
- One new dependency, `ws` 8.23.4, and the contract gets version 3.

**Nothing changes for a user yet.** The stream has no client in the repository until B-105, and it carries no session
until B-109. What it does carry from the first day is the list of devices.

**Not part of this change:** the store, the audit and actions (B-119); sessions themselves (B-109, B-201); settings and
their topic (B-111); the page that shows a new device (B-105); removing a device, and what its stream then gets (B-105
or B-202); a notice of the hub to its clients (B-119, see the design); a remote transport (Phase 7).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `hub-api`: the event stream: how a client connects, what it gets, who sees what, the limits, and the topic `devices`.
  One sentence of "A credential travels in the Authorization header" changes: on the stream it travels in the first
  message.
- `hub`: what a stop does with streams, and that every start begins a new history.

## Impact

- **One new dependency: `ws` 8.23.4** in `apps/hub`, with `@types/ws` for the build. Published on 2026-12-18, no
  dependencies, no install script. `@hono/node-server`, which the hub has, is built for it. Tried in a copy of this
  repository, with the gate of B-114 as it was merged: the hub stays one file.
- **`packages/contracts`:** version 3: the first message of a client, the topic `devices` with its shape, one more key
  in the snapshot, the codes with which a stream is closed. No new route, no new error code.
- **`apps/hub`:** `domain/` gets who sees what and the list of changes; `app/` the board and the stream; `adapters/` the
  WebSocket and the cursor. `adapters/server.ts` and `adapters/api.ts` change in a few lines each, and `app/devices.ts`
  learns to list its devices.
- **One test of B-114 changes with it:** "answers an upgrade that it refuses, and can stop while the client stays"
  expects that such a connection stays open. It is closed by the hub now.
- **CI:** B-117 splits the Windows job; see the design, "Tests".
- **Documents:** a note in ADR-0015, ROADMAP §3, `apps/hub/AGENTS.md`, `packages/contracts/AGENTS.md`, `CHANGELOG.md`.
