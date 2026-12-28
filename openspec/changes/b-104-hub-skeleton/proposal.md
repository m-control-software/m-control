# Proposal

## Why

The dashboard and everything after it need a process that runs all day (ADR-0015). Before it does anything useful, it
has to start and stop reliably on Windows and Linux, also after a crash. This change builds only that, with one route:
its health. It is the hub of a checkout; an installed version gets one with B-116.

## What Changes

- **A new app, `apps/hub`.** It serves `GET /api/health` on `127.0.0.1` and nothing else.
- **`mctl hub start`, `stop` and `status`.** `start` returns when the hub answers, or says why it did not start.
- **A local channel** for `stop` and `status`: a named pipe on Windows, a socket file in the state folder on Linux. A
  website cannot reach it. One hub runs per state folder.
- **A place of its own for each copy.** The hub of a checkout has port 29641 and `~/.m-control/state-dev`. Port 29640
  and `~/.m-control/state` are for the installed one.
- **An adapter from the routes of `packages/contracts` to Hono** (decides D-06), with one form for every error.
- **An OpenAPI file**, made from the contracts by `pnpm contracts`.
- **A log** of JSON lines with a fixed limit.
- First, in a commit of its own: the two leftovers of B-113.

Nothing changes for a tool, a config or a command that exists. No version is released before B-114.

**Not part of this change:** the hub in an installed version, an update and a rollback (B-116), autostart and a restart
after a crash (B-108), credentials, scopes and the checks of `Origin` and `Host` (B-114), a store and the event stream
(B-115), settings of the hub.

The first version of this proposal described B-116 too, and was more than an M. The owner agreed to the cut on
2026-12-28.

## Capabilities

### New Capabilities

- `hub`: the life of the hub as a user sees it: one per state folder, where each copy has its own, what a clean stop is,
  what is left after a crash, and the log.

### Modified Capabilities

- `cli`: the commands `mctl hub start`, `stop` and `status`, and the help.
- `hub-api`: what the hub answers now: health, errors, what it reads as a body, and the OpenAPI file.

## Impact

- **New dependencies**, only in `apps/hub`: `hono` 5.0.4 (public since 2026-12-21) and `@hono/node-server` 2.1.13 (since
  2026-12-15), both MIT, pinned to the exact version, without install scripts. `npm audit` finds nothing.
- **`core` gets two modules:** which copy of m-control this is (moved from `mctl`), and the client of the local channel.
- **The installer and the launcher do not change.** An installed `mctl hub start` says that its version has no hub.
- **`mctl` does not load zod or Hono.**
- **CI:** some more time in both jobs. The pull request has the numbers.
- **Documents:** ADR-0015 gets a note about the local channel, ROADMAP §5 the decision D-06.
