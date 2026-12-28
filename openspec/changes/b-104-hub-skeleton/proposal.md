# Proposal

## Why

The dashboard and everything after it need a process that runs all day (ADR-0015). Before it does anything useful, it
has to start and stop reliably on Windows and Linux, survive a crash, and never stay behind in an old version after an
update. This change builds only that, with one route: its health.

## What Changes

- **A new app, `apps/hub`.** It serves `GET /api/health` on `127.0.0.1` and nothing else.
- **`mctl hub start`, `stop` and `status`.** `start` returns when the hub answers, or says why it did not start.
- **A local channel** for `stop` and `status`: a named pipe on Windows, a socket file in the state folder on Linux. A
  website cannot reach it. One hub runs per state folder.
- **Two hubs side by side.** The installed one has port 29640 and `~/.m-control/state`, the one of a checkout 29641 and
  `~/.m-control/state-dev`.
- **A running hub follows the version.** After an update or a rollback, the hub of the new current version runs if one
  ran before, and none of another version stays. This also covers a version without a hub, such as v0.4.0.
- **The installer** copies the hub, and tries it before it switches.
- **An adapter from the routes of `packages/contracts` to Hono** (decides D-06), with one form for every error.
- **An OpenAPI file**, made from the contracts by `pnpm contracts`.
- **A log** of JSON lines with a fixed limit.
- First, in a commit of its own: the two leftovers of B-113.

Nothing changes for a tool, a config or a command that exists. No version is released before B-114.

**Not part of this change:** autostart and a restart after a crash (B-108), credentials, scopes and the checks of
`Origin` and `Host` (B-114), a store and the event stream (B-115), settings of the hub.

**This is more than an M.** [design.md](design.md#the-cut) shows a cut into two items: the hub from a checkout, and the
hub in an installed version. This document describes both.

## Capabilities

### New Capabilities

- `hub`: the life of the hub as a user sees it: one per state folder, two copies side by side, what a clean stop is,
  what is left after a crash, and the log.

### Modified Capabilities

- `cli`: the commands `mctl hub start`, `stop` and `status`, and the help.
- `installation`: a version contains the hub, the installer tries it, and a running hub follows a switch.
- `hub-api`: what the hub answers now: health, errors, what it reads as a body, and the OpenAPI file.

## Impact

- **New dependencies**, only in `apps/hub`: `hono` 5.0.4 (public since 2026-12-21) and `@hono/node-server` 2.1.13 (since
  2026-12-15), both MIT, pinned to the exact version, without install scripts. `npm audit` finds nothing.
- **`core` gets two modules:** which copy of m-control this is (moved from `mctl`), and the client of the local channel.
- **`scripts/install.mjs` and `scripts/launcher/after-switch.js` change. `launch.js` does not.**
- **An installed version** grows by about 220 kB. `mctl` does not load zod or Hono.
- **CI:** about 15 s more on Ubuntu and 30 to 60 s on Windows, which then takes about 6 of its 10 minutes (estimated).
- **Documents:** ADR-0015 gets a note about the local channel, ROADMAP §5 the decision D-06.
