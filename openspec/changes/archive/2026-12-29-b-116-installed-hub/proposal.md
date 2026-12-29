# Proposal

## Why

The hub exists only in a checkout (B-104). It has to be a part of an installed version, so that a branch or an agent
cannot change the one in daily use (ADR-0016). A hub runs for days, so it is still there when the version changes. Then
it would go on with old code, and nobody would notice.

## What Changes

- **A version has a hub.** The installer copies it next to `mctl`, and `mctl hub start` of an installed version works.
- **The installer tries the new hub before the switch.** It opens no port and touches no state for that, so the hub that
  runs does not notice. A new hub that does not load keeps the version in use.
- **After an update or a rollback, a hub of another version is replaced** by the one of the version that is current now,
  also when it hangs. When none runs, none is started and nothing is said.
- **A rollback to a version from before the hub stops the one that runs.** That is a small change in `launch.js`.
- **Nothing watches.** There is no second mechanism in the hub and no file that remembers, as an earlier proposal had
  (commit `102ee66`). `design.md` has what that gives up.

Nothing changes for a tool or a config. The change of the CLI is additive: an option that only `after-switch.js` uses.

**Not part of this change:** autostart, and a restart after a crash (B-108), credentials (B-114), a store and what a
rollback does with it (B-115). No version is released before B-114.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `installation`: a version has a hub, the installer tries it, and a running hub follows the version.
- `cli`: what an installed `mctl hub start` says, the option that people do not need, and when the output of a command
  stays open on Windows.
- `hub`: an installed hub and one of a checkout run next to each other.

## Impact

- **Code:** about 60 lines in `scripts/install.mjs`, `scripts/launcher/launch.js`, `scripts/launcher/after-switch.js`,
  `apps/hub/src/index.ts` and `apps/mctl/src/commands/hub.ts`. No new dependency.
- **`launch.js` changes for the first time since v0.4.0.** `design.md`, decision 9, says how every version survives it.
- **An update takes** about 0.1 s longer without a hub, 0.2 s with one and 14 s with one that hangs, measured on Linux.
- **CI on Windows:** 10 to 20 s more, estimated. The last run took 7:15 of its 10 minutes.
- **Documents:** a dated note in ADR-0016, and the ones in `tasks.md`.
