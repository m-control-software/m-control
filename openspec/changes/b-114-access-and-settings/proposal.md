# Proposal

## Why

The hub answers everybody who reaches its port, and it serves nothing but its health because of that. Before it gets
sessions, events and a page (B-115, B-105), every request has to say which device sends it, and every route has to say
what a device needs to use it (ADR-0015, ROADMAP §3, "Ready for trusted devices"). The same item decides where settings
live, because the design left that open.

## What Changes

- **One gate before all routes.** A request has to name the hub by its own address in `Host`, and may not come from a
  page of another origin. Every route but the public ones needs the credential of a device, and that device needs the
  scope of the route. A route without a scope keeps the hub from starting. The rule "a route that is not public keeps
  the hub from starting" goes.
- **A credential travels in `Authorization: Bearer`,** for every client, and nowhere else: no cookie, no part of an
  address. The hub allows no other origin (no CORS).
- **The hub remembers its devices** in `devices.json` in its state folder, without their credentials: only a digest of
  each. The file belongs to no version, so an update and a rollback keep it.
- **Whoever may use the local channel of B-104 gets a credential without having one:** this account, on this machine.
  `mctl` gets the credential of the CLI there, with `status` and `content` and never `approve` or `control`. A browser
  gets a one-time code there and trades it for its own credential at a new public route, `POST /api/sign-in`.
- **The contract gets version 2:** that route and its two shapes. No new error code and no new scope.
- **Decided, and built later:** where settings live. Shared ones are in the store of the hub, a screen's own in that
  browser. This change builds no setting.

**Nothing changes for a user yet.** `GET /api/health` answers as before, no command is new, and nothing that exists has
to be set up again. The first thing a user meets is `mctl hub open`, with the dashboard (B-105).

**Not part of this change:** the page side of the sign-in and `mctl hub open` (B-105); a list of devices and a way to
remove one (with the first client that stays, B-105 or B-202); the credential of the hooks (B-202); the credential on
the event stream (B-115); every setting (B-111, B-115, B-209); other devices, pairing and expiry (Phase 7).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `hub-api`: who gets in. The checks of `Host` and of the origin, the credential and how it travels, the scope of a
  route, the sign-in of a browser, and what each client of m-control gets.
- `hub`: what the hub keeps about its devices, and what the local channel hands out.
- `cli`: one more line of `mctl hub status`.

## Impact

- **No new dependency.** Random values and digests come from Node.
- **`packages/contracts`:** version 2, with a generated schema file and OpenAPI file that change with it.
- **`apps/hub`:** its first `domain/` folder, for the decision "may this request pass", without any Node built-in.
- **`packages/core`:** the client of the local channel learns two more questions. `mctl` gets no new command.
- **A new file in the state folder,** `devices.json`. From now on an older and a newer hub read the same file after an
  update and a rollback, so its format is a contract (`design.md`, decision 5).
- **B-116 (#48) changes some of the same files:** `apps/hub/src/index.ts`, `apps/hub/src/check.ts`,
  `apps/hub/AGENTS.md`, `apps/hub/test/trial-hub.ts`, `test/hub-sandbox.ts`, `test/hub-commands.int.test.ts`,
  `openspec/specs/hub/spec.md`, `openspec/specs/cli/spec.md`, `CHANGELOG.md`, `docs/ROADMAP.md` and
  `docs/architecture/constraints.md`. This change is built on `main` after #48 is merged. Its trial before a switch,
  `--check`, has to pass the gate without a file and without a port (decision 9).
- **Documents:** a note in ADR-0015 that closes "how a client gets its credential, which scopes the CLI gets and where
  settings live". No new ADR: see `design.md`, "Documents".
