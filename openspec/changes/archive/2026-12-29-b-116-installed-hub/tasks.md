# Tasks

A test comes first in each group, and is seen failing.

## 1. The hub in the version

- [x] 1.1 `--check` in `apps/hub`: it prints its version after one health request in memory, opens no port and writes
  nothing. A test runs it while a hub runs
- [x] 1.2 The installer copies the bundle of the hub and tries it after `mctl`, both with a limit. `install-update.int.test.ts`:
  a hub that fails, one that hangs, one of another version; nothing is changed then
- [x] 1.3 `mctl hub start` of an installed version whose hub is missing points to the installer

## 2. A hub follows the version

- [x] 2.1 Installed copies in `test/hub-sandbox.ts`: an `app/` folder with the real `launch.js`, `mctl.js` and
  `after-switch.js`
- [x] 2.2 `mctl hub start --after-switch`, and its call in `after-switch.js`. `test/hub-switch.int.test.ts`: runs,
  stopped, stopping, hung, the same version, a hub of a checkout, one that does not start
- [x] 2.3 A fault of the hub does not keep Chrome from being refreshed, and the other way round
- [x] 2.4 The usage text does not name the option, and any other argument is still refused

## 3. A rollback to a version without a hub

- [x] 3.1 `endHub()` in `launch.js`, with a hub that runs, with none, and between two versions with a hub

## 4. End to end

- [x] 4.1 `smoke-install`: start without the checkout, a development hub next to it, an update, the old folder renamed, a
  rollback, none after a stop
- [x] 4.2 With the real v0.4.0 on Linux, by hand: back, forward, and its installer. The output goes into the pull request

## 5. Documents

- [x] 5.1 The note in ADR-0016; ROADMAP §3, the row of `apps/hub`
- [x] 5.2 The purpose of `openspec/specs/hub/spec.md`: an installed version has a hub
- [x] 5.3 `README.md` and `QUICKSTART.md`: a hub that runs is replaced; `mctl hub stop` before installing a version from
  before the hub
- [x] 5.4 `apps/hub/AGENTS.md`: `--check`, and what a new part of the hub does in it. `AGENTS.md` and `CONTRIBUTING.md`
  (`smoke-install`), `docs/architecture/OVERVIEW.md` and `constraints.md`
- [x] 5.5 `CHANGELOG.md`

## 6. Finish

- [x] 6.1 `pnpm format` and every step of `pnpm verify`. The time of CI before and after, in the pull request

## Workflow follow-up

- Archive the change on the branch, with the specs synced.
- Give the orchestrator the steps for O-15, and what B-105, B-108, B-115 and B-302 get from `design.md`.
