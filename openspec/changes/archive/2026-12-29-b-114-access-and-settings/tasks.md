# Tasks

A test comes first in each group, and is seen failing. The change is built on `main` after B-116 (#48) is merged.

## 1. The contract, version 2

- [x] 1.1 `SignIn` (`code`, strict, no idempotency key) and `SignedIn` (`credential`, `device`), with valid and invalid
  samples. The route `signIn`: `POST /api/sign-in`, public
- [x] 1.2 The test that lists every route with its scope names two public routes. Raise `CONTRACT_VERSION`, run
  `pnpm contracts`
- [x] 1.3 The OpenAPI file says how a credential is sent, and which routes need none

## 2. The gate (`apps/hub/src/domain/`)

- [x] 2.1 `decide()`: the six checks of decision 6 in their order, from the facts of a request and a device. A unit
  test for every row of "What was tried", without Hono and without a port
- [x] 2.2 `pnpm boundaries` reports a Node built-in in that folder: it is the first file there

## 3. Devices

- [x] 3.1 The list in memory: the device of the CLI with a credential per run, one-time codes (once, 60 seconds, eight
  at most), a device for a traded code, the digest. Unit tests with a clock of the test
- [x] 3.2 `devices.json`: written whole and by a rename, mode 600, read at the start. Unknown fields, clients and scopes
  survive a write. A file that cannot be read is kept as `devices.unreadable.json`. Tests with a file of a "newer"
  version, a file that is cut off, and a reader that holds the file
- [x] 3.3 No file of the state folder holds a credential or a code: a test reads all of them after a sign-in

## 4. The API

- [x] 4.1 `createApi` gets the gate before all routes, the address of the hub and the devices. The check "a route that
  is not public" goes; a route without a scope of the contract keeps the hub from starting, by its name
- [x] 4.2 The tests of B-104 for `createApi` pass again, with an address and a credential. New: every route of the
  tests behind a scope, an unknown route with and without a credential, `WWW-Authenticate`, no `Access-Control-…` on any
  answer, and the marker that never comes back also in the new headers
- [x] 4.3 `POST /api/sign-in`, with every scenario of the spec. A sign-in that works is in the log, with the id of the
  device and without the code
- [x] 4.4 Over a real port and a real socket: two `Host` lines in both orders, a whole address as the target,
  `localhost`
- [x] 4.5 `--check` passes with devices in memory, tries the gate too, and fails for a route without a scope

## 5. The channel

- [x] 5.1 The commands `credential` and `code` in the hub, only while it runs. `core` gets the two questions, and the
  status one more field for a file of devices that was lost
- [x] 5.2 Through real processes: `mctl`'s credential gets 403 at a route that needs `approve`; it is gone after an
  update and a rollback, and that of a browser still works; a credential of the installed hub gets 401 at the hub of a
  checkout. In the tests of B-104 and B-116, so that no further hub has to start
- [x] 5.3 `mctl hub status` says when the devices were lost
- [x] 5.4 `pnpm smoke`: a request without a credential gets 401, the health still answers, and a code from the channel
  is traded for a credential that works

## 6. Documents

- [x] 6.1 The note in ADR-0015. ROADMAP §3, "Ready for trusted devices": what B-114 built. `docs/design/README.md`:
  where settings are stored, from decision 10
- [x] 6.2 `apps/hub/AGENTS.md` (the gate, `domain/`, the rules of `devices.json`, what a WebSocket has to call),
  `packages/contracts/AGENTS.md`, `AGENTS.md`, `docs/architecture/constraints.md` (§3 and enforcement), `README.md` (a
  machine with other users), `REVIEW.md` (a new public route, a cookie, a header that allows an origin)
- [x] 6.3 The purpose of `openspec/specs/hub-api/spec.md`: who gets in is there now

## 7. Finish

- [x] 7.1 `CHANGELOG.md`
- [x] 7.2 `pnpm format` and every step of `pnpm verify`. The time of CI before and after, in the pull request

## Workflow follow-up

- Archive the change on the branch, with the specs synced.
- In the HANDOFF: the check by hand on Windows for O-15 (another user and `devices.json`, another user and the
  channel), and what B-105, B-108, B-111, B-115 and B-202 get from `design.md`.
